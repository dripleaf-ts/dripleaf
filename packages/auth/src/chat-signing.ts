import {
  createPrivateKey,
  createPublicKey,
  createSign,
  createVerify,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  type KeyObject,
} from "node:crypto"

const SIGNATURE_LENGTH = 256
export const MAX_LAST_SEEN = 20

const DEFAULT_LIFETIME_MS = 48 * 60 * 60 * 1000

export interface ChatSessionUpdateFields {
  sessionId: Uint8Array

  expiresAt: bigint

  publicKey: Uint8Array

  keySignature: Uint8Array | null
}

export interface ChatSessionOptions {
  sessionId?: string

  expiresAt?: number | bigint

  refreshedAfter?: number | bigint

  keySignature?: Uint8Array | null

  keyPair?: { publicKey: KeyObject; privateKey: KeyObject }
  now?: number
}

export interface ChatMessageSignInput {
  playerUuid: string | Uint8Array

  sessionUuid: string | Uint8Array

  index: number

  timestamp: number
  salt: bigint | number
  message: string

  lastSeen?: ReadonlyArray<Uint8Array>
}

export interface SignChatOptions {
  playerUuid: string | Uint8Array
  timestamp: number
  salt: bigint | number
  lastSeen?: ReadonlyArray<Uint8Array>
}

export interface LastSeenUpdate {
  offset: number

  acknowledged: Uint8Array

  checksum: number

  signatures: Uint8Array[]
}

function signatureChecksum(signature: Uint8Array): number {
  let hash = 1
  for (const byte of signature) hash = (31 * hash + (byte > 127 ? byte - 256 : byte)) | 0
  return hash
}

export function lastSeenChecksum(signatures: ReadonlyArray<Uint8Array>): number {
  let checksum = 1
  for (const signature of signatures) checksum = (31 * checksum + signatureChecksum(signature)) | 0
  const byte = checksum & 0xff
  return byte === 0 ? 1 : byte
}

export interface SignedCommandArgument {
  name: string
  signature: Uint8Array
}

export interface ChatCommandSignedFields {
  command: string
  timestamp: bigint
  salt: bigint
  signatures: SignedCommandArgument[]
  lastSeenOffset: number
  lastSeenBits: Uint8Array
  lastSeenChecksum: number
}

export interface BuildChatCommandSignedOptions {
  command: string

  timestamp: number | bigint
  salt: number | bigint

  signatures?: ReadonlyArray<SignedCommandArgument>

  lastSeen?: LastSeenUpdate
}

export function buildChatCommandSigned(options: BuildChatCommandSignedOptions): ChatCommandSignedFields {
  const command = options.command.startsWith("/") ? options.command.slice(1) : options.command
  if (command.length === 0) throw new RangeError("command must not be empty")
  if (command.length > 32767) throw new RangeError("command is longer than 32767 characters")

  const signatures = options.signatures ?? []
  if (signatures.length > 8) throw new RangeError("at most 8 argument signatures")
  for (const { name, signature } of signatures) {
    if (name.length === 0 || name.length > 16) throw new RangeError("argument names must contain 1 to 16 characters")
    if (signature.length !== SIGNATURE_LENGTH) throw new RangeError("argument signatures must be 256 bytes")
  }

  return {
    command,
    timestamp: asUint64(options.timestamp, "timestamp"),
    salt: asUint64(options.salt, "salt"),
    signatures: signatures.map(({ name, signature }) => ({ name, signature: new Uint8Array(signature) })),
    lastSeenOffset: options.lastSeen?.offset ?? 0,
    lastSeenBits: options.lastSeen ? new Uint8Array(options.lastSeen.acknowledged) : new Uint8Array(3),
    lastSeenChecksum: options.lastSeen?.checksum ?? lastSeenChecksum([]),
  }
}

interface LastSeenEntry {
  globalIndex: number
  signature: Uint8Array
  pending: boolean
}

export class LastSeenTracker {
  private readonly entries: (LastSeenEntry | null)[] = Array(MAX_LAST_SEEN).fill(null)
  private tail = 0
  private offset = 0
  private lastSignature?: Uint8Array

  track(globalIndex: number, signature: Uint8Array | null | undefined): boolean {
    if (!signature || signature.length !== SIGNATURE_LENGTH) return false
    if (this.lastSignature && sameBytes(this.lastSignature, signature)) return false
    this.lastSignature = new Uint8Array(signature)
    this.entries[this.tail] = { globalIndex, signature: new Uint8Array(signature), pending: true }
    this.tail = (this.tail + 1) % MAX_LAST_SEEN
    this.offset += 1
    return true
  }

  signatures(): Uint8Array[] {
    const out: Uint8Array[] = []
    for (let i = 0; i < MAX_LAST_SEEN; i++) {
      const entry = this.entries[(this.tail + i) % MAX_LAST_SEEN]
      if (entry) out.push(entry.signature)
    }
    return out
  }

  remove(target: number | Uint8Array): boolean {
    // only still-pending entries can be ignored (vanilla ignorePending):
    // null the slot in place so every other entry keeps its bit position,
    // and leave lastSignature untouched
    for (let i = 0; i < MAX_LAST_SEEN; i++) {
      const slot = (this.tail + i) % MAX_LAST_SEEN
      const entry = this.entries[slot]
      if (!entry) continue
      const matches = typeof target === "number" ? entry.globalIndex === target : sameBytes(entry.signature, target)
      if (!matches) continue
      if (!entry.pending) continue
      this.entries[slot] = null
      return true
    }
    return false
  }

  takeUpdate(): LastSeenUpdate {
    const acknowledged = new Uint8Array(3)
    const signatures: Uint8Array[] = []
    for (let i = 0; i < MAX_LAST_SEEN; i++) {
      const entry = this.entries[(this.tail + i) % MAX_LAST_SEEN]
      if (!entry) continue
      acknowledged[i >> 3] |= 1 << (i & 7)
      signatures.push(entry.signature)
      entry.pending = false
    }
    const offset = this.takeOffset()
    return { offset, acknowledged, checksum: lastSeenChecksum(signatures), signatures }
  }

  get pendingOffset(): number {
    return this.offset
  }

  takeOffset(): number {
    const offset = this.offset
    this.offset = 0
    return offset
  }

  reset(): void {
    this.entries.fill(null)
    this.tail = 0
    this.offset = 0
    this.lastSignature = undefined
  }
}

// mirrors vanilla MessageSignatureCache: every received signed message is
// pushed in arrival order, and packed ids in delete_chat / player_chat
// previous[] index into it (packed id = cache index + 1, 0 = inline bytes)
export class MessageSignatureCache {
  private readonly entries: (Uint8Array | null)[] = Array(128).fill(null)
  private next = 0

  push(signature: Uint8Array): number {
    const id = this.next
    this.entries[id] = new Uint8Array(signature)
    this.next = (this.next + 1) % this.entries.length
    return id
  }

  unpack(id: number): Uint8Array | undefined {
    return this.entries[id] ?? undefined
  }

  clear(): void {
    this.entries.fill(null)
    this.next = 0
  }
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

export function chatUuidToBytes(uuid: string): Uint8Array {
  const hex = uuid.replaceAll("-", "")
  if (!/^[0-9a-fA-F]{32}$/.test(hex)) throw new Error(`invalid uuid: ${uuid}`)
  return new Uint8Array(Buffer.from(hex, "hex"))
}

function asUint64(value: bigint | number, name: string): bigint {
  if (typeof value === "number") {
    if (!Number.isInteger(value) || value < 0) throw new RangeError(`${name} must be a non-negative integer`)
    value = BigInt(value)
  }
  return BigInt.asUintN(64, value)
}

function asBytes(value: string | Uint8Array, name: string): Uint8Array {
  const out = typeof value === "string" ? chatUuidToBytes(value) : value
  if (out.length !== 16) throw new RangeError(`${name} must be 16 bytes`)
  return out
}

export function buildChatMessagePayload(input: ChatMessageSignInput): Uint8Array {
  if (!Number.isInteger(input.index) || input.index < 0 || input.index > 0xffffffff) {
    throw new RangeError(`message index out of range: ${input.index}`)
  }
  if (!Number.isFinite(input.timestamp) || input.timestamp < 0) {
    throw new RangeError(`timestamp must be epoch milliseconds: ${input.timestamp}`)
  }

  const playerUuid = asBytes(input.playerUuid, "player UUID")
  const sessionUuid = asBytes(input.sessionUuid, "session UUID")
  const message = new TextEncoder().encode(input.message)
  const lastSeen = input.lastSeen ?? []
  if (lastSeen.length > MAX_LAST_SEEN) throw new RangeError(`at most ${MAX_LAST_SEEN} last-seen signatures`)
  for (const signature of lastSeen) {
    if (signature.length !== SIGNATURE_LENGTH) throw new RangeError("last-seen signatures must be 256 bytes")
  }

  const size = 4 + 16 + 16 + 4 + 8 + 8 + 4 + message.length + 4 + lastSeen.length * SIGNATURE_LENGTH
  const buffer = Buffer.alloc(size)

  let offset = 0
  buffer.writeInt32BE(1, offset)
  offset += 4
  buffer.set(playerUuid, offset)
  offset += 16
  buffer.set(sessionUuid, offset)
  offset += 16
  buffer.writeUInt32BE(input.index, offset)
  offset += 4
  buffer.writeBigUInt64BE(asUint64(input.salt, "salt"), offset)
  offset += 8
  buffer.writeBigUInt64BE(BigInt(Math.floor(input.timestamp / 1000)), offset)
  offset += 8
  buffer.writeUInt32BE(message.length, offset)
  offset += 4
  buffer.set(message, offset)
  offset += message.length
  buffer.writeInt32BE(lastSeen.length, offset)
  offset += 4
  for (const signature of lastSeen) {
    buffer.set(signature, offset)
    offset += SIGNATURE_LENGTH
  }

  return new Uint8Array(buffer)
}

export function buildPlayerSessionKeySignaturePayload(
  playerUuid: string | Uint8Array,
  expiresAt: number | bigint,
  publicKeyDer: Uint8Array,
): Uint8Array {
  const uuid = asBytes(playerUuid, "player UUID")
  const buffer = Buffer.alloc(16 + 8 + publicKeyDer.length)
  buffer.set(uuid, 0)
  buffer.writeBigUInt64BE(asUint64(expiresAt, "expiresAt"), 16)
  buffer.set(publicKeyDer, 24)
  return new Uint8Array(buffer)
}

export function verifyChatMessageSignature(
  publicKeyDer: Uint8Array,
  signature: Uint8Array,
  input: ChatMessageSignInput,
): boolean {
  if (signature.length !== SIGNATURE_LENGTH) return false
  try {
    const key = createPublicKey({ key: Buffer.from(publicKeyDer), format: "der", type: "spki" })
    const verifier = createVerify("sha256")
    verifier.update(buildChatMessagePayload(input))
    verifier.end()
    return verifier.verify(key, Buffer.from(signature))
  } catch {
    return false
  }
}

export class ChatSession {
  readonly sessionId: string
  readonly sessionIdBytes: Uint8Array
  readonly expiresAt: bigint
  readonly refreshedAfter: bigint
  readonly publicKey: KeyObject
  readonly privateKey: KeyObject

  readonly publicKeyDer: Uint8Array
  keySignature: Uint8Array | null

  messagesSent = 0

  constructor(options: ChatSessionOptions = {}) {
    this.sessionId = options.sessionId ?? randomUUID()
    this.sessionIdBytes = chatUuidToBytes(this.sessionId)
    this.expiresAt = asUint64(options.expiresAt ?? (options.now ?? Date.now()) + DEFAULT_LIFETIME_MS, "expiresAt")
    const fallbackRefreshTime = this.expiresAt > 5n * 60_000n ? this.expiresAt - 5n * 60_000n : this.expiresAt
    this.refreshedAfter = asUint64(options.refreshedAfter ?? fallbackRefreshTime, "refreshedAfter")
    this.keySignature = options.keySignature ?? null

    if (options.keyPair) {
      this.publicKey = options.keyPair.publicKey
      this.privateKey = options.keyPair.privateKey
    } else {
      const pair = generateKeyPairSync("rsa", { modulusLength: 2048 })
      this.publicKey = pair.publicKey
      this.privateKey = pair.privateKey
    }
    this.publicKeyDer = new Uint8Array(this.publicKey.export({ type: "spki", format: "der" }))
  }

  get publicKeyDerBase64(): string {
    return Buffer.from(this.publicKeyDer).toString("base64")
  }

  get hasMojangSignature(): boolean {
    return this.keySignature !== null
  }

  randomSalt(): bigint {
    return randomBytes(8).readBigUInt64BE(0)
  }

  sessionUpdate(): ChatSessionUpdateFields {
    return {
      sessionId: new Uint8Array(this.sessionIdBytes),
      expiresAt: this.expiresAt,
      publicKey: new Uint8Array(this.publicKeyDer),
      keySignature: this.keySignature ? new Uint8Array(this.keySignature) : null,
    }
  }

  newMessageChain(): ChatSession {
    return new ChatSession({
      expiresAt: this.expiresAt,
      refreshedAfter: this.refreshedAfter,
      keySignature: this.keySignature,
      keyPair: { publicKey: this.publicKey, privateKey: this.privateKey },
    })
  }

  signMessage(input: Omit<ChatMessageSignInput, "sessionUuid">): Uint8Array {
    const payload = buildChatMessagePayload({ ...input, sessionUuid: this.sessionIdBytes })
    const signer = createSign("sha256")
    signer.update(payload)
    signer.end()
    const signature = signer.sign(this.privateKey)
    if (signature.length !== SIGNATURE_LENGTH) {
      throw new Error(`unexpected RSA signature length ${signature.length}; expected ${SIGNATURE_LENGTH}`)
    }
    return new Uint8Array(signature)
  }

  signChatMessage(message: string, options: SignChatOptions): Uint8Array {
    if (this.messagesSent >= 0x7fffffff) throw new RangeError("chat message index exhausted; refresh the session")
    const signature = this.signMessage({
      playerUuid: options.playerUuid,
      index: this.messagesSent,
      timestamp: options.timestamp,
      salt: options.salt,
      message,
      lastSeen: options.lastSeen,
    })
    this.messagesSent += 1
    return signature
  }
}

export interface MojangCertificates {
  keyPair: { privateKey: string; publicKey: string }
  publicKeySignatureV2: string
  expiresAt: string
  refreshedAfter?: string
}

function decodePemBody(pem: string): Buffer {
  const body = pem
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replaceAll(/\s+/g, "")
  if (!body) throw new Error("empty PEM key")
  return Buffer.from(body, "base64")
}

export async function fetchMojangChatSession(
  accessToken: string,
  options: { fetch?: typeof fetch; sessionId?: string } = {},
): Promise<ChatSession> {
  const doFetch = options.fetch ?? fetch
  const res = await doFetch("https://api.minecraftservices.com/player/certificates", {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: "",
  })
  if (!res.ok) throw new Error(`certificate request failed: ${res.status} ${await res.text()}`)

  const certs = (await res.json()) as MojangCertificates
  const expiresAt = Date.parse(certs.expiresAt)
  const refreshedAfter = certs.refreshedAfter ? Date.parse(certs.refreshedAfter) : undefined
  if (!Number.isFinite(expiresAt) || (refreshedAfter !== undefined && !Number.isFinite(refreshedAfter))) {
    throw new Error("certificate response contains an invalid key date")
  }
  const privateKey = createPrivateKey({
    key: decodePemBody(certs.keyPair.privateKey),
    format: "der",
    type: "pkcs8",
  })
  const publicKey = createPublicKey({
    key: decodePemBody(certs.keyPair.publicKey),
    format: "der",
    type: "spki",
  })

  return new ChatSession({
    sessionId: options.sessionId,
    expiresAt,
    refreshedAfter,
    keyPair: { publicKey, privateKey },
    keySignature: new Uint8Array(Buffer.from(certs.publicKeySignatureV2, "base64")),
  })
}
