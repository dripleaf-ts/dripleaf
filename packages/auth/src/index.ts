import { createHash, randomUUID } from "node:crypto"
import { chmodSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"

export interface AuthProfile {
  username: string
  uuid: string
  accessToken?: string
}

/**
 * Base class for auth providers. Subclass it to plug in your own account
 * flow; the client only calls getProfile() (and joinServer() on
 * online-mode servers, when implemented).
 */
export abstract class Auth<Profile extends AuthProfile = AuthProfile> {
  abstract getProfile(): Promise<Profile>

  joinServer?(serverHash: string): Promise<void>
}

export type AuthProvider = Auth

export interface DeviceCode {
  userCode: string
  verificationUri: string
  message: string
  expiresIn: number
  interval: number
}

export interface MicrosoftAuthOptions {
  cacheFile?: string
  clientId?: string
  onDeviceCode?: (code: DeviceCode) => void
  fetch?: typeof fetch
}

interface CachedTokens {
  microsoft?: { accessToken: string; refreshToken: string; expiresAt: number }
  minecraft?: { accessToken: string; expiresAt: number; profile: AuthProfile }
}

const DEFAULT_CLIENT_ID = "00000000402b5328"
const LIVE_SCOPE = "service::user.auth.xboxlive.com::MBI_SSL"
const AZURE_SCOPE = "XboxLive.signin offline_access"
const REFRESH_MARGIN_MS = 60_000

export function minecraftServerHash(serverId: string, secret: Uint8Array, publicKey: Uint8Array): string {
  const digest = createHash("sha1").update(serverId, "utf8").update(secret).update(publicKey).digest()
  const unsigned = BigInt(`0x${digest.toString("hex")}`)
  const signed = digest[0] >= 0x80 ? unsigned - (1n << 160n) : unsigned
  return signed.toString(16)
}

export function offlineUuid(username: string): string {
  const hash = createHash("md5").update(`OfflinePlayer:${username}`).digest()
  hash[6] = (hash[6] & 0x0f) | 0x30
  hash[8] = (hash[8] & 0x3f) | 0x80
  const hex = hash.toString("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export class OfflineAuth extends Auth {
  readonly username: string

  constructor(username: string) {
    super()
    this.username = username
  }

  async getProfile(): Promise<AuthProfile> {
    return { username: this.username, uuid: offlineUuid(this.username) }
  }
}

export class MicrosoftAuth extends Auth {
  private readonly cacheFile?: string
  private readonly clientId: string
  private readonly doFetch: typeof fetch
  private tokens: CachedTokens = {}
  private pending?: Promise<AuthProfile>

  constructor(private readonly options: MicrosoftAuthOptions = {}) {
    super()
    this.cacheFile = options.cacheFile
    this.clientId = options.clientId ?? DEFAULT_CLIENT_ID
    this.doFetch = options.fetch ?? fetch
    this.loadCache()
  }

  private loadCache(): void {
    if (!this.cacheFile) return
    try {
      const saved = JSON.parse(readFileSync(this.cacheFile, "utf8")) as CachedTokens | null
      this.tokens = saved ?? {}

      chmodSync(this.cacheFile, 0o600)
    } catch {
      this.tokens = {}
    }
  }

  private saveCache(): void {
    if (!this.cacheFile) return
    // the cache is an optimization: a successful login must not fail just
    // because the cache path is unwritable — keep the token in memory
    try {
      const dir = dirname(this.cacheFile)
      mkdirSync(dir, { recursive: true, mode: 0o700 })
      const temp = `${this.cacheFile}.${randomUUID()}.tmp`
      try {
        writeFileSync(temp, JSON.stringify(this.tokens, null, 2), { mode: 0o600, flag: "wx" })
        renameSync(temp, this.cacheFile)
      } catch (error) {
        try {
          unlinkSync(temp)
        } catch {}
        throw error
      }
    } catch {
      return
    }
  }

  async getProfile(): Promise<AuthProfile> {
    const cached = this.tokens.minecraft
    if (this.pending) return this.pending
    if (cached && cached.expiresAt > Date.now() + REFRESH_MARGIN_MS && cached.profile?.uuid && cached.accessToken) {
      return { ...cached.profile, accessToken: cached.accessToken }
    }
    this.pending = this.login().finally(() => {
      this.pending = undefined
    })
    return this.pending
  }

  private async login(): Promise<AuthProfile> {
    const microsoft = await this.microsoftToken()
    const xbl = await this.xboxLive(microsoft)
    const minecraft = await this.minecraftToken(xbl.token, xbl.uhs)
    const profile = await this.fetchProfile(minecraft.accessToken)
    this.tokens.minecraft = {
      ...minecraft,
      profile,
    }
    this.saveCache()
    return { ...profile }
  }

  private async microsoftToken(): Promise<string> {
    const cached = this.tokens.microsoft
    if (cached?.accessToken && cached.expiresAt > Date.now() + REFRESH_MARGIN_MS) return cached.accessToken

    if (cached?.refreshToken) {
      const refreshed = await this.refresh(cached.refreshToken).catch(() => undefined)
      if (refreshed) {
        this.tokens.microsoft = refreshed
        this.saveCache()
        return refreshed.accessToken
      }
    }
    return this.deviceCodeFlow()
  }

  private get live(): boolean {
    return !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(this.clientId)
  }

  private get scope(): string {
    return this.live ? LIVE_SCOPE : AZURE_SCOPE
  }

  private get deviceCodeUrl(): string {
    return this.live
      ? "https://login.live.com/oauth20_connect.srf"
      : "https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode"
  }

  private get tokenUrl(): string {
    return this.live
      ? "https://login.live.com/oauth20_token.srf"
      : "https://login.microsoftonline.com/consumers/oauth2/v2.0/token"
  }

  private async refresh(refreshToken: string): Promise<NonNullable<CachedTokens["microsoft"]>> {
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      client_id: this.clientId,
      refresh_token: refreshToken,
      scope: this.scope,
    })
    const res = await this.doFetch(this.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    })
    if (!res.ok) throw new Error(`token refresh failed: ${res.status} ${await res.text()}`)
    const json = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number }
    if (!json.access_token) throw new Error("token refresh response had no access_token")
    return {
      accessToken: json.access_token,
      refreshToken: json.refresh_token ?? refreshToken,
      expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
    }
  }

  private async deviceCodeFlow(): Promise<string> {
    const startBody = new URLSearchParams({ client_id: this.clientId, scope: this.scope })
    if (this.live) startBody.set("response_type", "device_code")
    const start = await this.doFetch(this.deviceCodeUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: startBody,
    })
    if (!start.ok) throw new Error(`device code request failed: ${start.status} ${await start.text()}`)
    const code = (await start.json()) as {
      device_code: string
      user_code: string
      verification_uri: string
      message: string
      expires_in: number
      interval: number
    }
    const info: DeviceCode = {
      userCode: code.user_code,
      verificationUri: code.verification_uri,
      message: code.message,
      expiresIn: code.expires_in,
      interval: code.interval,
    }
    if (this.options.onDeviceCode) this.options.onDeviceCode(info)
    else console.log(`\nMicrosoft login: go to ${info.verificationUri} and enter ${info.userCode}\n`)

    const deadline = Date.now() + (code.expires_in || 900) * 1000
    let interval = Math.max(1, code.interval || 5)
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, interval * 1000))
      const body = new URLSearchParams({
        grant_type: this.live ? "device_code" : "urn:ietf:params:oauth:grant-type:device_code",
        client_id: this.clientId,
        device_code: code.device_code,
      })
      const res = await this.doFetch(this.tokenUrl, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body,
      })
      // token errors (authorization_pending etc.) arrive as JSON on 4xx;
      // a non-JSON error page (e.g. HTML 502) must fail with its status
      const json = (await res.json().catch(() => {
        throw new Error(`Microsoft token endpoint failed: ${res.status}`)
      })) as {
        access_token?: string
        refresh_token?: string
        expires_in?: number
        error?: string
      }
      if (json.access_token) {
        const token = {
          accessToken: json.access_token,
          refreshToken: json.refresh_token ?? "",
          expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
        }
        this.tokens.microsoft = token
        this.saveCache()
        return token.accessToken
      }
      if (json.error === "slow_down") {
        interval += 5
      } else if (json.error !== "authorization_pending") {
        throw new Error(`Microsoft login failed: ${json.error ?? "unknown error"}`)
      }
    }
    throw new Error("Microsoft device code expired")
  }

  private async xboxLive(accessToken: string): Promise<{ token: string; uhs: string }> {
    const authRes = await this.doFetch("https://user.auth.xboxlive.com/user/authenticate", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        Properties: {
          AuthMethod: "RPS",
          SiteName: "user.auth.xboxlive.com",
          // live/MSA tokens take the "d=" prefix; Entra (Azure) tokens are bare
          RpsTicket: this.live ? `d=${accessToken}` : accessToken,
        },
        RelyingParty: "http://auth.xboxlive.com",
        TokenType: "JWT",
      }),
    })
    if (!authRes.ok) throw new Error(`Xbox Live auth failed: ${authRes.status} ${await authRes.text()}`)
    const auth = (await authRes.json()) as { Token: string; DisplayClaims: { xui: { uhs: string }[] } }
    const uhs = auth.DisplayClaims.xui[0]?.uhs
    if (!uhs) throw new Error("Xbox Live response had no user hash")

    const xstsRes = await this.doFetch("https://xsts.auth.xboxlive.com/xsts/authorize", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        Properties: { SandboxId: "RETAIL", UserTokens: [auth.Token] },
        RelyingParty: "rp://api.minecraftservices.com/",
        TokenType: "JWT",
      }),
    })
    if (!xstsRes.ok) {
      const body = (await xstsRes.json().catch(() => ({}))) as { XErr?: number }
      const hints: Record<number, string> = {
        2148916233: "this account has never signed up for Xbox Live",
        2148916235: "Xbox Live is not available in this account's country",
        2148916238: "this is a child account and needs to be added to a family",
      }
      throw new Error(`XSTS auth failed: ${hints[body.XErr ?? 0] ?? body.XErr ?? xstsRes.status}`)
    }
    const xsts = (await xstsRes.json()) as { Token: string; DisplayClaims: { xui: { uhs: string }[] } }
    return { token: xsts.Token, uhs: xsts.DisplayClaims.xui[0]?.uhs ?? uhs }
  }

  private async minecraftToken(xstsToken: string, uhs: string): Promise<{ accessToken: string; expiresAt: number }> {
    const res = await this.doFetch("https://api.minecraftservices.com/authentication/login_with_xbox", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ identityToken: `XBL3.0 x=${uhs};${xstsToken}` }),
    })
    if (!res.ok) throw new Error(`Minecraft auth failed: ${res.status} ${await res.text()}`)
    const json = (await res.json()) as { access_token?: string; expires_in?: number }
    if (
      !json.access_token ||
      typeof json.expires_in !== "number" ||
      !Number.isFinite(json.expires_in) ||
      json.expires_in <= 0
    )
      throw new Error("Minecraft auth response had no valid access token lifetime")
    return { accessToken: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 }
  }

  private async fetchProfile(accessToken: string): Promise<AuthProfile> {
    const res = await this.doFetch("https://api.minecraftservices.com/minecraft/profile", {
      headers: { authorization: `Bearer ${accessToken}`, accept: "application/json" },
    })
    if (!res.ok) throw new Error(`could not read Minecraft profile (does this account own the game?): ${res.status}`)
    const json = (await res.json()) as { id: string; name: string }
    if (!/^[0-9a-fA-F]{32}$/.test(json.id ?? "")) throw new Error("Minecraft profile response had an invalid id")
    const hex = json.id
    const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    return { username: json.name, uuid, accessToken }
  }

  async joinServer(serverHash: string): Promise<void> {
    const { accessToken, uuid } = await this.getProfile()
    if (!accessToken || !uuid) throw new Error("not logged in")
    const res = await this.doFetch("https://sessionserver.mojang.com/session/minecraft/join", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ accessToken, selectedProfile: uuid.replaceAll("-", ""), serverId: serverHash }),
    })
    if (!res.ok) throw new Error(`session join failed: ${res.status} ${await res.text()}`)
  }
}
export * from "./chat-signing"
