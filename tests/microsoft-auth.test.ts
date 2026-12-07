import { expect, spyOn, test } from "bun:test"
import { chmodSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { MicrosoftAuth } from "@dripleaf/auth"

test("refreshes an expired in-memory Minecraft token on reconnect and preserves cache directory mode", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dripleaf-auth-"))
  const cacheFile = join(dir, "auth.json")
  const now = Date.now()
  const clock = spyOn(Date, "now").mockReturnValue(now)
  let exchanges = 0
  const refreshTokens: (string | null)[] = []
  const sessionTokens: string[] = []
  const fakeFetch: typeof fetch = Object.assign(
    async (input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> => {
      const url = new URL(String(input))
      switch (url.hostname) {
        case "login.live.com": {
          expect(init?.body).toBeInstanceOf(URLSearchParams)
          const body = new URLSearchParams(String(init?.body))
          expect(body.get("grant_type")).toBe("refresh_token")
          refreshTokens.push(body.get("refresh_token"))
          return Response.json({ access_token: "mock-refreshed-ms-token", expires_in: 120 })
        }
        case "user.auth.xboxlive.com":
        case "xsts.auth.xboxlive.com":
          return Response.json({ Token: "mock-xbox-token", DisplayClaims: { xui: [{ uhs: "mock-user-hash" }] } })
        case "api.minecraftservices.com":
          if (url.pathname === "/authentication/login_with_xbox") {
            exchanges++
            return Response.json({ access_token: `mock-minecraft-token-${exchanges}`, expires_in: 120 })
          }
          return Response.json({ id: "a".repeat(32), name: "TestBot" })
        case "sessionserver.mojang.com": {
          expect(typeof init?.body).toBe("string")
          const { accessToken } = JSON.parse(String(init?.body)) as { accessToken: string }
          sessionTokens.push(accessToken)
          return new Response(null, { status: 204 })
        }
        default:
          throw new Error(`Unexpected request to ${url.hostname}`)
      }
    },
    { preconnect: fetch.preconnect },
  )
  try {
    chmodSync(dir, 0o750)
    writeFileSync(
      cacheFile,
      JSON.stringify({
        microsoft: { accessToken: "mock-ms-token", refreshToken: "mock-refresh", expiresAt: now - 1 },
      }),
      { mode: 0o640 },
    )
    const auth = new MicrosoftAuth({ cacheFile, fetch: fakeFetch })
    const first = await auth.getProfile()
    expect(first.accessToken).toBe("mock-minecraft-token-1")
    expect((await new MicrosoftAuth({ cacheFile, fetch: fakeFetch }).getProfile()).accessToken).toBe(first.accessToken)
    await auth.joinServer("mock-server-hash")
    clock.mockReturnValue(now + 121_000)
    await Promise.all([auth.joinServer("mock-server-hash"), auth.getProfile()])
    expect(exchanges).toBe(2)
    expect(refreshTokens).toEqual(["mock-refresh", "mock-refresh"])
    expect(sessionTokens).toEqual(["mock-minecraft-token-1", "mock-minecraft-token-2"])
    expect(statSync(dir).mode & 0o777).toBe(0o750)
    expect(statSync(cacheFile).mode & 0o777).toBe(0o600)
  } finally {
    clock.mockRestore()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("increases Microsoft device-code polling interval after slow_down", async () => {
  const delays: number[] = []
  const start = spyOn(Date, "now").mockReturnValue(1_000)
  const timer = spyOn(globalThis, "setTimeout").mockImplementation(((callback: TimerHandler, delay?: number) => {
    delays.push(Number(delay))
    if (typeof callback === "function") callback()
    return 0 as unknown as ReturnType<typeof setTimeout>
  }) as unknown as typeof setTimeout)
  let tokenPoll = 0
  const fakeFetch: typeof fetch = Object.assign(
    async (input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> => {
      const url = new URL(String(input))
      const body = new URLSearchParams(String(init?.body ?? ""))
      if (body.get("grant_type") === "urn:ietf:params:oauth:grant-type:device_code") {
        tokenPoll++
        if (tokenPoll === 1) return Response.json({ error: "slow_down" }, { status: 400 })
        if (tokenPoll === 2) return Response.json({ error: "authorization_pending" }, { status: 400 })
        return Response.json({ access_token: "mock-ms-token", refresh_token: "mock-refresh", expires_in: 3600 })
      }
      if (url.pathname.endsWith("/devicecode")) {
        return Response.json({
          device_code: "mock-device-code",
          user_code: "ABCD-EFGH",
          verification_uri: "https://microsoft.com/devicelogin",
          message: "Enter your code",
          expires_in: 600,
          interval: 2,
        })
      }
      if (url.hostname === "user.auth.xboxlive.com" || url.hostname === "xsts.auth.xboxlive.com") {
        return Response.json({ Token: "mock-xbox-token", DisplayClaims: { xui: [{ uhs: "mock-user-hash" }] } })
      }
      if (url.hostname === "api.minecraftservices.com") {
        if (url.pathname.endsWith("/login_with_xbox")) {
          return Response.json({ access_token: "mock-minecraft-token", expires_in: 3600 })
        }
        return Response.json({ id: "a".repeat(32), name: "TestBot" })
      }
      throw new Error(`Unexpected request to ${url.hostname}`)
    },
    { preconnect: fetch.preconnect },
  )

  try {
    const auth = new MicrosoftAuth({
      clientId: "12345678-1234-1234-1234-123456789abc",
      fetch: fakeFetch,
      onDeviceCode: () => {},
    })
    expect((await auth.getProfile()).username).toBe("TestBot")
    expect(tokenPoll).toBe(3)
    expect(delays).toEqual([2_000, 7_000, 7_000])
  } finally {
    timer.mockRestore()
    start.mockRestore()
  }
})
