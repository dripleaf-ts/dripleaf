import { describe, expect, test } from "bun:test"
import { CHAT_ACK_THRESHOLD, ChatSocialState, buildChatAck } from "../packages/client/src/chat-social"
import { LastSeenTracker, buildChatCommandSigned, lastSeenChecksum } from "../packages/auth/src/chat-signing"
import { Client } from "../packages/client/src/client"
import { chatHandlers } from "../packages/client/src/dispatch/chat"
import { ChatTypeHolder, PlayerChat } from "@dripleaf/protocol"

const ALICE = "00112233-4455-6677-8899-aabbccddeeff"
const BOB = "ffeeddcc-bbaa-9988-7766-554433221100"

const signature = (value: number) => new Uint8Array(256).fill(value)

function chat(input: Partial<Parameters<ChatSocialState["rememberChat"]>[0]> = {}) {
  return {
    globalIndex: 0,
    senderUuid: ALICE,
    senderName: "Alice",
    index: 0,
    signature: signature(1),
    timestamp: 1_700_000_000_000n,
    salt: 42n,
    message: "hello",
    ...input,
  }
}

describe("hidden messages", () => {
  test("keeps per-sender index lists", () => {
    const social = new ChatSocialState()
    social.hide(ALICE, 3)
    social.hide(ALICE, 5)
    social.hide(BOB, 3)

    expect(social.isHidden(ALICE, 3)).toBe(true)
    expect(social.isHidden(ALICE, 4)).toBe(false)
    expect(social.isHidden(BOB, 3)).toBe(true)
    expect(social.isHidden(BOB, 5)).toBe(false)
    expect([...social.hiddenIndices(ALICE)].sort()).toEqual([3, 5])
    expect([...social.hiddenIndices("unknown")]).toEqual([])
  })

  test("unhides only the requested index", () => {
    const social = new ChatSocialState()
    social.hide(ALICE, 3)
    social.hide(ALICE, 4)
    social.unhide(ALICE, 3)

    expect(social.isHidden(ALICE, 3)).toBe(false)
    expect(social.isHidden(ALICE, 4)).toBe(true)
    expect(social.hiddenIndices(ALICE).size).toBe(1)
  })
})

describe("deleted messages", () => {
  test("removes a pending signature leaving a hole in the ack window", () => {
    const tracker = new LastSeenTracker()
    for (let i = 0; i < 4; i++) tracker.track(i, signature(i))

    const social = new ChatSocialState({ lastSeen: tracker })
    social.rememberChat(chat({ globalIndex: 2, index: 2, signature: signature(2) }))

    expect(social.noteDeleted(signature(2))).toBe(true)
    expect(social.isDeleted(signature(2))).toBe(true)
    expect(social.isDeleted(2)).toBe(true)
    expect(social.isDeleted(1)).toBe(false)

    const update = tracker.takeUpdate()
    expect(update.signatures).toEqual([signature(0), signature(1), signature(3)])
    // hole at the deleted entry's bit (bit 18), others keep their positions
    expect([...update.acknowledged]).toEqual([0x00, 0x00, 0x0b])
    expect(update.offset).toBe(4)
    expect(update.checksum).toBe(lastSeenChecksum([signature(0), signature(1), signature(3)]))
  })

  test("accepts a global index and remembers the matching signature", () => {
    const tracker = new LastSeenTracker()
    tracker.track(9, signature(9))

    const social = new ChatSocialState({ lastSeen: tracker })
    social.rememberChat(chat({ globalIndex: 9, signature: signature(9), message: "later" }))

    expect(social.noteDeleted(9)).toBe(true)
    expect(social.isDeleted(9)).toBe(true)
    expect(social.isDeleted(signature(9))).toBe(true)
    expect(tracker.signatures()).toEqual([])
  })

  test("records unknown deletions but reports they were not tracked", () => {
    const social = new ChatSocialState()
    expect(social.noteDeleted(signature(8))).toBe(false)
    expect(social.isDeleted(signature(8))).toBe(true)
    expect(social.deletedSignatures).toHaveLength(1)
  })
})

describe("acknowledgements", () => {
  test("uses vanilla's 64-message threshold by default", () => {
    const social = new ChatSocialState()
    expect(CHAT_ACK_THRESHOLD).toBe(64)
    expect(social.shouldAcknowledge(63)).toBe(false)
    expect(social.shouldAcknowledge(64)).toBe(true)
    expect(social.shouldAcknowledge(65)).toBe(true)
  })

  test("counts signed chat and resets after building the packet", () => {
    const social = new ChatSocialState()
    for (let i = 0; i < 64; i++) {
      social.rememberChat(chat({ globalIndex: i, index: i, signature: signature(i) }))
    }
    expect(social.pendingAcknowledgements).toBe(64)
    expect(social.shouldAcknowledge()).toBe(true)
    expect(social.acknowledgedPacket()).toEqual({ messages: 64 })
    expect(social.pendingAcknowledgements).toBe(0)
  })
})

describe("ack state and completion entries", () => {
  test("acknowledgedPacket snapshots and clears pending", () => {
    const social = new ChatSocialState({ acknowledgeThreshold: 2 })
    social.rememberChat(chat({ globalIndex: 0, signature: signature(0) }))
    social.rememberChat(chat({ globalIndex: 1, signature: signature(1) }))
    social.rememberChat(chat({ globalIndex: 2, signature: null }))

    expect(social.pendingAcknowledgements).toBe(2)
    expect(social.shouldAcknowledge()).toBe(true)
    expect(social.acknowledgedPacket()).toEqual({ messages: 2 })
    expect(social.pendingAcknowledgements).toBe(0)
    expect(social.shouldAcknowledge()).toBe(false)
    expect(buildChatAck(0)).toEqual({ messages: 0 })
    expect(() => buildChatAck(-1)).toThrow()
  })

  test("custom_chat_completions add, remove and set", () => {
    const social = new ChatSocialState()
    social.applyCompletions(0, ["apple", "apricot"])
    social.applyCompletions(0, ["apple", "avocado"])
    expect([...social.completions]).toEqual(["apple", "apricot", "avocado"])

    social.applyCompletions(1, ["apricot"])
    expect([...social.completions]).toEqual(["apple", "avocado"])

    social.applyCompletions(2, ["banana", "banana", "blueberry"])
    expect([...social.completions]).toEqual(["banana", "blueberry"])
  })
})

describe("player cache", () => {
  test("merges player info updates and names", () => {
    const social = new ChatSocialState()
    social.applyPlayerInfo(0x01, [{ uuid: ALICE, name: "Alice", displayName: { text: "Alice!" } }])

    expect(social.playerName(ALICE)).toBe("Alice")
    expect(social.player(ALICE)?.displayName).toEqual({ text: "Alice!" })

    social.applyPlayerInfo(0x10, [{ uuid: ALICE, latency: 42 }])
    expect(social.player(ALICE)?.latency).toBe(42)
    expect(social.playerName(ALICE)).toBe("Alice")

    const chatSession = {
      sessionId: "01020304-0506-0708-090a-0b0c0d0e0f10",
      expiresAt: 123n,
      publicKey: new Uint8Array([1]),
      signature: new Uint8Array([2]),
    }
    social.applyPlayerInfo(0x02, [{ uuid: ALICE, chatSession }])
    expect(social.player(ALICE)?.chatSession).toEqual(chatSession)
    social.applyPlayerInfo(0x02, [{ uuid: ALICE, chatSession: null }])
    expect(social.player(ALICE)?.chatSession).toBeNull()

    social.applyPlayerInfo(0x20, [{ uuid: ALICE, displayName: null }])
    expect(social.player(ALICE)?.displayName).toBeNull()

    social.applyPlayerRemove([ALICE])
    expect(social.player(ALICE)).toBeUndefined()
    expect(social.players).toHaveLength(0)
  })

  test("uuids are matched case-insensitively", () => {
    const social = new ChatSocialState()
    social.applyPlayerInfo(0x01, [{ uuid: ALICE.toUpperCase(), name: "Alice" }])
    expect(social.playerName(ALICE)).toBe("Alice")
  })
})

describe("signed command payload", () => {
  test("fills the chat_command_signed fields", () => {
    const fields = buildChatCommandSigned({
      command: "/msg Alice hi",
      timestamp: 1_700_000_000_123,
      salt: 0x0102030405060708n,
    })

    expect(fields.command).toBe("msg Alice hi")
    expect(fields.timestamp).toBe(1_700_000_000_123n)
    expect(fields.salt).toBe(0x0102030405060708n)
    expect(fields.signatures).toEqual([])
    expect(fields.lastSeenOffset).toBe(0)
    expect([...fields.lastSeenBits]).toEqual([0, 0, 0])
    expect(fields.lastSeenChecksum).toBe(1)
  })

  test("takes a last-seen snapshot and copies argument signatures", () => {
    const tracker = new LastSeenTracker()
    tracker.track(0, signature(0))
    tracker.track(1, signature(1))

    const fields = buildChatCommandSigned({
      command: "msg Alice hi",
      timestamp: 1n,
      salt: 2n,
      signatures: [{ name: "target", signature: signature(3) }],
      lastSeen: tracker.takeUpdate(),
    })

    expect(fields.lastSeenOffset).toBe(2)
    expect([...fields.lastSeenBits]).toEqual([0x00, 0x00, 0x0c])
    expect(fields.lastSeenChecksum).toBe(lastSeenChecksum([signature(0), signature(1)]))
    expect(fields.signatures[0].name).toBe("target")
    expect(fields.signatures[0].signature).toEqual(signature(3))
  })

  test("rejects bad commands and signatures", () => {
    expect(() => buildChatCommandSigned({ command: "/", timestamp: 1, salt: 1 })).toThrow()
    expect(() =>
      buildChatCommandSigned({
        command: "msg",
        timestamp: 1,
        salt: 1,
        signatures: [{ name: "target", signature: new Uint8Array(255) }],
      }),
    ).toThrow()
    expect(() =>
      buildChatCommandSigned({
        command: "msg Alice hi",
        timestamp: 1,
        salt: 1,
        signatures: [{ name: "message_argument_name_too_long", signature: signature(1) }],
      }),
    ).toThrow(RangeError)
  })
})

describe("client chat acknowledgements", () => {
  test("sends an acknowledgement after 64 signed messages", () => {
    const client = new Client({ host: "localhost" })
    const sent: { name: string; data: unknown }[] = []
    client.connection.send = (packet) => sent.push({ name: packet.name, data: packet.data })

    for (let index = 0; index < CHAT_ACK_THRESHOLD; index++) {
      chatHandlers.player_chat(
        client,
        new PlayerChat(
          index,
          ALICE,
          index,
          signature(index + 1),
          "hello",
          BigInt(index + 1),
          BigInt(index + 1),
          new ChatTypeHolder(0, null),
          "Alice",
          null,
        ),
      )
    }

    expect(sent).toEqual([{ name: "chat_ack", data: { messages: CHAT_ACK_THRESHOLD } }])
    expect(client.social.pendingAcknowledgements).toBe(0)
    client.sendChat("reply")
    expect((sent[1]!.data as { offset: number }).offset).toBe(0)
  })
})
