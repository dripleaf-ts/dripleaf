import { describe, expect, test } from "bun:test"
import { constants, generateKeyPairSync, verify } from "node:crypto"
import { createServer } from "node:net"
import {
  ChatSession,
  LastSeenTracker,
  buildChatMessagePayload,
  buildPlayerSessionKeySignaturePayload,
  fetchMojangChatSession,
  lastSeenChecksum,
  chatUuidToBytes,
} from "../packages/auth/src/chat-signing"
import { Client } from "../packages/client/src/client"

const PLAYER_UUID = "00112233-4455-6677-8899-aabbccddeeff"
const SESSION_UUID = "01020304-0506-0708-090a-0b0c0d0e0f10"

function hex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex")
}

describe("uuid helpers", () => {
  test("parses dashed and plain uuids", () => {
    expect(hex(chatUuidToBytes(PLAYER_UUID))).toBe("00112233445566778899aabbccddeeff")
    expect(hex(chatUuidToBytes("00112233445566778899aabbccddeeff"))).toBe("00112233445566778899aabbccddeeff")
  })

  test("rejects bad uuids", () => {
    expect(() => chatUuidToBytes("nope")).toThrow()
    expect(() => chatUuidToBytes("00112233-4455-6677-8899-aabbccddeef")).toThrow()
  })
})

describe("chat message payload", () => {
  test("matches the 26.3 byte layout", () => {
    const payload = buildChatMessagePayload({
      playerUuid: PLAYER_UUID,
      sessionUuid: SESSION_UUID,
      index: 7,
      salt: 0x0102030405060708n,
      timestamp: 1700000000123,
      message: "hi",
    })

    const expected = [
      "00000001",
      "00112233445566778899aabbccddeeff",
      "0102030405060708090a0b0c0d0e0f10",
      "00000007",
      "0102030405060708",
      "000000006553f100",
      "00000002",
      "6869",
      "00000000",
    ].join("")

    expect(hex(payload)).toBe(expected)
  })

  test("appends last-seen signatures oldest to newest", () => {
    const a = new Uint8Array(256).fill(0xaa)
    const b = new Uint8Array(256).fill(0xbb)
    const payload = buildChatMessagePayload({
      playerUuid: PLAYER_UUID,
      sessionUuid: SESSION_UUID,
      index: 0,
      salt: 0n,
      timestamp: 0,
      message: "",
      lastSeen: [a, b],
    })

    expect(payload.length).toBe(4 + 16 + 16 + 4 + 8 + 8 + 4 + 0 + 4 + 512)
    expect(hex(payload.slice(-516, -512))).toBe("00000002")
    expect(hex(payload.slice(-512, -256))).toBe("aa".repeat(256))
    expect(hex(payload.slice(-256))).toBe("bb".repeat(256))
  })

  test("rejects oversized or malformed last-seen sets", () => {
    const base = {
      playerUuid: PLAYER_UUID,
      sessionUuid: SESSION_UUID,
      index: 0,
      salt: 0n,
      timestamp: 0,
      message: "",
    }
    expect(() =>
      buildChatMessagePayload({ ...base, lastSeen: Array.from({ length: 21 }, () => new Uint8Array(256)) }),
    ).toThrow()
    expect(() => buildChatMessagePayload({ ...base, lastSeen: [new Uint8Array(255)] })).toThrow()
    expect(() => buildChatMessagePayload({ ...base, index: -1 })).toThrow()
  })

  test("player session key signature payload is uuid || expiry || key", () => {
    const key = Uint8Array.from([1, 2, 3])
    const payload = buildPlayerSessionKeySignaturePayload(PLAYER_UUID, 1700000000123, key)
    expect(hex(payload)).toBe("00112233445566778899aabbccddeeff" + "0000018bcfe5687b" + "010203")
  })
})

describe("ChatSession", () => {
  test("creates a 2048-bit session with DER public key and update fields", () => {
    const timestamp = 1700000000123
    const session = new ChatSession({ now: timestamp })

    expect(session.sessionId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(session.sessionIdBytes.length).toBe(16)
    expect(session.publicKeyDer.length).toBeGreaterThan(0)
    expect(session.publicKey.asymmetricKeyType).toBe("rsa")
    expect(session.publicKey.asymmetricKeyDetails?.modulusLength).toBe(2048)
    expect(session.expiresAt).toBe(BigInt(timestamp + 48 * 60 * 60 * 1000))

    const update = session.sessionUpdate()
    expect(update.sessionId).toEqual(session.sessionIdBytes)
    expect(update.expiresAt).toBe(session.expiresAt)
    expect(update.publicKey).toEqual(session.publicKeyDer)
    expect(update.keySignature).toBeNull()
    expect(session.hasMojangSignature).toBe(false)
  })

  test("signs a 256-byte message signature that verifies with the public key", () => {
    const session = new ChatSession({ now: 1700000000123 })
    const input = {
      playerUuid: PLAYER_UUID,
      index: 3,
      timestamp: 1700000000123,
      salt: 0xdeadbeefcafebaben,
      message: "hello world",
    }

    const signature = session.signMessage(input)
    expect(signature.length).toBe(256)

    const payload = buildChatMessagePayload({ ...input, sessionUuid: session.sessionIdBytes })
    expect(verify("sha256", payload, { key: session.publicKey, padding: constants.RSA_PKCS1_PADDING }, signature)).toBe(
      true,
    )

    const tampered = buildChatMessagePayload({ ...input, message: "hello worle", sessionUuid: session.sessionIdBytes })
    expect(
      verify("sha256", tampered, { key: session.publicKey, padding: constants.RSA_PKCS1_PADDING }, signature),
    ).toBe(false)

    const broken = new Uint8Array(signature)
    broken[0] ^= 1
    expect(verify("sha256", payload, { key: session.publicKey, padding: constants.RSA_PKCS1_PADDING }, broken)).toBe(
      false,
    )
  })

  test("signChatMessage tracks the session message index", () => {
    const session = new ChatSession()
    const first = session.signChatMessage("one", { playerUuid: PLAYER_UUID, timestamp: 1700000000000, salt: 1n })
    const second = session.signChatMessage("two", { playerUuid: PLAYER_UUID, timestamp: 1700000001000, salt: 2n })

    expect(session.messagesSent).toBe(2)
    const firstPayload = buildChatMessagePayload({
      playerUuid: PLAYER_UUID,
      sessionUuid: session.sessionIdBytes,
      index: 0,
      timestamp: 1700000000000,
      salt: 1n,
      message: "one",
    })
    const secondPayload = buildChatMessagePayload({
      playerUuid: PLAYER_UUID,
      sessionUuid: session.sessionIdBytes,
      index: 1,
      timestamp: 1700000001000,
      salt: 2n,
      message: "two",
    })
    expect(verify("sha256", firstPayload, session.publicKey, first)).toBe(true)
    expect(verify("sha256", secondPayload, session.publicKey, second)).toBe(true)
  })

  test("starts a fresh message chain without mutating the supplied session", () => {
    const session = new ChatSession()
    session.signChatMessage("one", { playerUuid: PLAYER_UUID, timestamp: 1700000000000, salt: 1n })

    const next = session.newMessageChain()

    expect(next).not.toBe(session)
    expect(next.sessionId).not.toBe(session.sessionId)
    expect(next.messagesSent).toBe(0)
    expect(next.publicKeyDer).toEqual(session.publicKeyDer)
    expect(next.keySignature).toBe(session.keySignature)
    expect(next.refreshedAfter).toBe(session.refreshedAfter)
    expect(session.messagesSent).toBe(1)
  })

  test("random salts fit in a u64", () => {
    const session = new ChatSession()
    for (let i = 0; i < 20; i++) {
      const salt = session.randomSalt()
      expect(salt >= 0n && salt <= 0xffffffffffffffffn).toBe(true)
    }
  })

  test("accepts a mojang key signature", () => {
    const session = new ChatSession({ keySignature: new Uint8Array([1, 2, 3]) })
    expect(session.hasMojangSignature).toBe(true)
    expect(session.sessionUpdate().keySignature).toEqual(new Uint8Array([1, 2, 3]))
  })
})

describe("last-seen tracking", () => {
  const signature = (value: number) => new Uint8Array(256).fill(value)

  test("keeps the last 20 signatures in arrival order", () => {
    const tracker = new LastSeenTracker()
    for (let i = 0; i < 25; i++) expect(tracker.track(i, signature(i))).toBe(true)

    const update = tracker.takeUpdate()
    expect(update.offset).toBe(25)
    expect(update.signatures).toHaveLength(20)
    expect(update.signatures[0]).toEqual(signature(5))
    expect(update.signatures[19]).toEqual(signature(24))
    expect([...update.acknowledged]).toEqual([0xff, 0xff, 0x0f])
    expect(update.checksum).toBe(lastSeenChecksum(update.signatures))
  })

  test("partial windows only set the high bits and reset the offset", () => {
    const tracker = new LastSeenTracker()
    for (let i = 0; i < 3; i++) tracker.track(i, signature(i))

    const update = tracker.takeUpdate()
    expect(update.offset).toBe(3)
    expect([...update.acknowledged]).toEqual([0x00, 0x00, 0x0e])

    const next = tracker.takeUpdate()
    expect(next.offset).toBe(0)
    expect(next.acknowledged).toEqual(update.acknowledged)
    expect(next.checksum).toBe(update.checksum)
  })

  test("ignores unsigned and repeated signatures", () => {
    const tracker = new LastSeenTracker()
    expect(tracker.track(0, null)).toBe(false)
    expect(tracker.track(1, new Uint8Array(255))).toBe(false)
    expect(tracker.track(2, signature(7))).toBe(true)
    expect(tracker.track(3, signature(7))).toBe(false)

    const update = tracker.takeUpdate()
    expect(update.offset).toBe(1)
    expect(update.signatures).toEqual([signature(7)])
    expect([...update.acknowledged]).toEqual([0x00, 0x00, 0x08])
  })

  test("checksum is stable and replaces zero with one", () => {
    const a = signature(3)
    const b = new Uint8Array(256).fill(9)
    b[42] = 201
    expect(lastSeenChecksum([])).toBe(1)
    expect(lastSeenChecksum([a])).toBe(lastSeenChecksum([a]))
    expect(lastSeenChecksum([a, b])).toBe(lastSeenChecksum([a, b]))
    expect(lastSeenChecksum([a, b])).not.toBe(lastSeenChecksum([b, a]))

    const zero = new Uint8Array(256)
    zero[255] = 224
    expect(lastSeenChecksum([zero])).toBe(1)
  })
})

describe("Client.signChatMessage", () => {
  const signature = (value: number) => new Uint8Array(256).fill(value)

  test("signs with the tracker update and advances the session index", () => {
    const session = new ChatSession({ sessionId: SESSION_UUID })
    const client = new Client({ host: "localhost" })
    client.profile = { username: "Bot", uuid: PLAYER_UUID }
    client.chatSession = session

    const first = signature(1)
    const second = signature(2)
    client.lastSeen.track(10, first)
    client.lastSeen.track(11, second)

    const signed = client.signChatMessage("hello")
    expect(signed).not.toBeNull()
    expect(signed!.offset).toBe(2)
    expect([...signed!.acknowledged]).toEqual([0x00, 0x00, 0x0c])
    expect(signed!.checksum).toBe(lastSeenChecksum([first, second]))
    expect(session.messagesSent).toBe(1)

    const payload = buildChatMessagePayload({
      playerUuid: PLAYER_UUID,
      sessionUuid: session.sessionIdBytes,
      index: 0,
      timestamp: Number(signed!.timestamp),
      salt: signed!.salt,
      message: "hello",
      lastSeen: [first, second],
    })
    expect(verify("sha256", payload, session.publicKey, signed!.signature)).toBe(true)

    const next = client.signChatMessage("again")
    expect(next!.offset).toBe(0)
    expect([...next!.acknowledged]).toEqual([0x00, 0x00, 0x0c])
    expect(session.messagesSent).toBe(2)
  })

  test("returns null without a session or profile", () => {
    const client = new Client({ host: "localhost" })
    expect(client.signChatMessage("offline")).toBeNull()

    client.profile = { username: "Bot", uuid: PLAYER_UUID }
    expect(client.signChatMessage("offline")).toBeNull()

    client.chatSession = new ChatSession()
    client.profile = undefined
    expect(client.signChatMessage("offline")).toBeNull()
  })
})

describe("Client.sendChatCommand", () => {
  const signature = (value: number) => new Uint8Array(256).fill(value)

  type SentPacket = { name: string; id: number; value: unknown }
  type CommandFields = {
    command: string
    timestamp: bigint
    salt: bigint
    signatures: { name: string; signature: Uint8Array }[]
    lastSeenOffset: number
    lastSeenBits: Uint8Array
    lastSeenChecksum: number
  }

  function capture(client: Client): SentPacket[] {
    const sent: SentPacket[] = []
    client.connection.send = (packet) => {
      sent.push({ name: packet.name, id: packet.id, value: packet.data })
    }
    return sent
  }

  function setMessageCommand(client: Client): void {
    client.commands = {
      rootIndex: 0,
      nodes: [
        {
          flags: 0,
          executable: false,
          restricted: false,
          children: [1],
          redirect: null,
          type: 0,
          name: "",
          parser: null,
          suggestions: null,
        },
        {
          flags: 0,
          executable: false,
          restricted: false,
          children: [2],
          redirect: null,
          type: 1,
          name: "msg",
          parser: null,
          suggestions: null,
        },
        {
          flags: 0,
          executable: false,
          restricted: false,
          children: [3],
          redirect: null,
          type: 2,
          name: "targets",
          parser: {
            type: 6,
            min: null,
            max: null,
            stringType: 0,
            single: true,
            playersOnly: true,
            allowsMultiple: false,
            identifier: "",
          },
          suggestions: null,
        },
        {
          flags: 0,
          executable: true,
          restricted: false,
          children: [],
          redirect: null,
          type: 2,
          name: "message",
          parser: {
            type: 20,
            min: null,
            max: null,
            stringType: 0,
            single: false,
            playersOnly: false,
            allowsMultiple: false,
            identifier: "",
          },
          suggestions: null,
        },
      ],
    }
  }

  function setPlainCommand(client: Client): void {
    client.commands = {
      rootIndex: 0,
      nodes: [
        {
          flags: 0,
          executable: false,
          restricted: false,
          children: [1],
          redirect: null,
          type: 0,
          name: "",
          parser: null,
          suggestions: null,
        },
        {
          flags: 0,
          executable: true,
          restricted: false,
          children: [],
          redirect: null,
          type: 1,
          name: "ping",
          parser: null,
          suggestions: null,
        },
      ],
    }
  }

  test("uses a plain command when the parsed command has no signable arguments", () => {
    const session = new ChatSession({ sessionId: SESSION_UUID })
    const client = new Client({ host: "localhost" })
    client.chatSession = session
    setPlainCommand(client)

    const first = signature(1)
    const second = signature(2)
    client.lastSeen.track(10, first)
    client.lastSeen.track(11, second)

    const sent = capture(client)
    client.sendChatCommand("/ping")

    expect(sent).toHaveLength(1)
    expect(sent[0]!.id).toBe(0x07)
    expect(sent[0]!.name).toBe("chat_command")
    expect(sent[0]!.value).toEqual({ command: "ping" })
    expect(session.messagesSent).toBe(0)
  })

  test("finds and signs message arguments from the server command tree", () => {
    const session = new ChatSession({ sessionId: SESSION_UUID })
    const client = new Client({ host: "localhost" })
    client.chatSession = session
    client.chatSessionReady = true
    client.profile = { uuid: PLAYER_UUID, username: "Bot" }
    setMessageCommand(client)
    const previous = signature(31)
    client.lastSeen.track(10, previous)
    const sent = capture(client)

    client.sendChatCommand("/msg Bob hi there")

    const fields = sent[0]?.value as CommandFields
    const signed = fields.signatures[0]
    expect(signed.name).toBe("message")
    const payload = buildChatMessagePayload({
      playerUuid: PLAYER_UUID,
      sessionUuid: SESSION_UUID,
      index: 0,
      timestamp: Number(fields.timestamp),
      salt: fields.salt,
      message: "hi there",
      lastSeen: [previous],
    })
    expect(verify("sha256", payload, session.publicKey, signed.signature)).toBe(true)
    expect(fields.lastSeenOffset).toBe(1)
  })

  test("sends an unsigned command without a session", () => {
    const client = new Client({ host: "localhost" })
    const sent = capture(client)

    client.sendChatCommand("say hi")

    expect(sent).toHaveLength(1)
    expect(sent[0]!.id).toBe(0x07)
    expect(sent[0]!.name).toBe("chat_command")
    expect(sent[0]!.value).toEqual({ command: "say hi" })
  })
})

describe("Client.sendChat", () => {
  test("includes last-seen acknowledgements when sending unsigned chat", () => {
    const client = new Client({ host: "localhost" })
    const sent: { value: unknown }[] = []
    client.connection.send = (packet) => sent.push({ value: packet.data })
    const first = new Uint8Array(256).fill(41)
    const second = new Uint8Array(256).fill(42)
    client.lastSeen.track(10, first)
    client.lastSeen.track(11, second)

    client.sendChat("hello")

    const fields = sent[0]!.value as {
      signature: Uint8Array | null
      offset: number
      acknowledged: Uint8Array
      checksum: number
    }
    expect(fields.signature).toBeNull()
    expect(fields.offset).toBe(2)
    expect([...fields.acknowledged]).toEqual([0, 0, 0x0c])
    expect(fields.checksum).toBe(lastSeenChecksum([first, second]))

    client.sendChat("again")
    expect((sent[1]!.value as typeof fields).offset).toBe(0)
  })
})

describe("Client reconnect chat state", () => {
  test("resets last-seen state and forks the supplied session", async () => {
    const server = createServer((socket) => socket.destroy())
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    const address = server.address()
    if (!address || typeof address === "string") throw new Error("expected a TCP address")

    const suppliedSession = new ChatSession()
    suppliedSession.signChatMessage("before", { playerUuid: PLAYER_UUID, timestamp: 1, salt: 1n })
    const client = new Client({ host: "127.0.0.1", port: address.port, chatSigning: suppliedSession })
    client.spawned = true
    client.lastSeen.track(1, new Uint8Array(256).fill(1))
    client.social.noteSignedMessage()

    try {
      await expect(client.connect()).rejects.toThrow()

      expect(client.chatSession).not.toBe(suppliedSession)
      expect(client.chatSession!.sessionId).not.toBe(suppliedSession.sessionId)
      expect(client.chatSession!.messagesSent).toBe(0)
      expect(suppliedSession.messagesSent).toBe(1)
      expect(client.lastSeen.signatures()).toEqual([])
      expect(client.lastSeen.takeUpdate().offset).toBe(0)
      expect(client.social.pendingAcknowledgements).toBe(0)
    } finally {
      client.quit()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
})

describe("fetchMojangChatSession", () => {
  test("builds a session from the certificates response", async () => {
    const pair = generateKeyPairSync("rsa", { modulusLength: 2048 })
    const privateKey = pair.privateKey.export({ type: "pkcs8", format: "der" })
    const publicKey = pair.publicKey.export({ type: "spki", format: "der" })
    const pem = (label: string, der: Buffer) =>
      `-----BEGIN ${label}-----\n${der.toString("base64").replaceAll(/(.{64})/g, "$1\n")}\n-----END ${label}-----\n`
    const signatureV2 = Buffer.alloc(256, 7)
    const expiresAt = "2026-12-07T00:00:00Z"
    const refreshedAfter = "2026-12-06T00:00:00Z"

    const fakeFetch = (async (url: string, init: RequestInit) => {
      expect(url).toBe("https://api.minecraftservices.com/player/certificates")
      expect(init.method).toBe("POST")
      expect((init.headers as Record<string, string>).authorization).toBe("Bearer token")
      return new Response(
        JSON.stringify({
          keyPair: {
            privateKey: pem("RSA PRIVATE KEY", privateKey),
            publicKey: pem("RSA PUBLIC KEY", publicKey),
          },
          publicKeySignatureV2: signatureV2.toString("base64"),
          expiresAt,
          refreshedAfter,
        }),
        { status: 200 },
      )
    }) as unknown as typeof fetch

    const session = await fetchMojangChatSession("token", { fetch: fakeFetch, sessionId: SESSION_UUID })
    expect(session.sessionId).toBe(SESSION_UUID)
    expect(session.expiresAt).toBe(BigInt(Date.parse(expiresAt)))
    expect(session.refreshedAfter).toBe(BigInt(Date.parse(refreshedAfter)))
    expect(session.keySignature).toEqual(new Uint8Array(signatureV2))
    expect(session.publicKeyDer).toEqual(new Uint8Array(publicKey))

    const signature = session.signChatMessage("online", {
      playerUuid: PLAYER_UUID,
      timestamp: Date.now(),
      salt: session.randomSalt(),
    })
    expect(signature.length).toBe(256)
  })

  test("throws on a failed request", async () => {
    const fakeFetch = (async () => new Response("nope", { status: 401 })) as unknown as typeof fetch
    await expect(fetchMojangChatSession("bad", { fetch: fakeFetch })).rejects.toThrow("certificate request failed: 401")
  })
})
