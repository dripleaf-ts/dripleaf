import { describe, expect, test } from "bun:test"
import { REGISTRY, RegistryData } from "../packages/protocol/src/registries"
import {
  Reader,
  chatToPlain,
  type ChatComponent,
  type ChatTypeHolder,
  type NbtValue,
  type PlayerChat,
} from "../packages/protocol/src"
import { Client as ClientClass } from "../packages/client/src/client"
import { formatPlayerChat } from "../packages/client/src/chat-format"
import { PlayClientboundBossEventPacket } from "dripleaf/packets"
import {
  PlayClientboundPlayerChatPacket,
  PlayClientboundPlayerInfoUpdatePacket,
  PlayClientboundPlayerCombatKillPacket,
  PlayClientboundSetHealthPacket,
  PlayClientboundSystemChatPacket,
} from "dripleaf/packets"
import { Writer } from "dripleaf/codec"
import { type SendablePacket } from "dripleaf/protocol"

const compound = (value: Record<string, NbtValue>): NbtValue => ({ type: "compound", value })
const str = (value: string): NbtValue => ({ type: "string", value })
const list = (value: NbtValue[]): NbtValue => ({ type: "list", elementType: 8, value })

const textChatType = compound({
  chat: compound({
    translation_key: str("chat.type.text"),
    parameters: list([str("sender"), str("content")]),
    style: compound({ color: str("yellow") }),
  }),
  narration: compound({
    translation_key: str("chat.type.text.narrate"),
    parameters: list([str("sender"), str("content")]),
    style: compound({}),
  }),
})

function registryWithChatType(): RegistryData {
  const registry = new RegistryData()
  registry.apply({ id: REGISTRY.chatType, entries: [{ key: "minecraft:chat", value: textChatType }] })
  return registry
}

function receivePacket(client: ClientClass, packet: SendablePacket): void {
  const writer = new Writer().writeVarInt(packet.id)
  packet.write(writer)
  client.receive(writer.finish())
}

describe("network chat encoding", () => {
  test("round trips a translated component with mixed arguments and style", () => {
    const content = {
      translate: "chat.type.text",
      color: "gold",
      with: ["Alex", { text: "Hello", bold: true, extra: [{ text: "!", bold: false }] }],
    } satisfies ChatComponent
    const packet = new PlayClientboundSystemChatPacket({ content, actionBar: false })

    expect(PlayClientboundSystemChatPacket.fromBuffer(packet.toBuffer()).data.content).toEqual(content)
  })

  test("keeps an omitted boss bar title compatible with an empty component", () => {
    const id = "00112233-4455-6677-8899-aabbccddeeff"
    for (const operation of [0, 3]) {
      const packet = new PlayClientboundBossEventPacket({ id, operation })
      expect(PlayClientboundBossEventPacket.fromBuffer(packet.toBuffer()).data.name).toEqual({ text: "" })
    }
  })
})

describe("formatPlayerChat", () => {
  test("formats minecraft:chat sender and content through the registry", () => {
    const component = formatPlayerChat({
      chatType: { id: 1, inline: null },
      registry: registryWithChatType(),
      sender: "Alice",
      content: "hello",
    })

    expect(component).toMatchObject({ translate: "chat.type.text", color: "yellow" })
    expect(component).toHaveProperty("with", ["Alice", "hello"])
  })

  test("formats an inline chat type using ChatTypeParameter ids", () => {
    const chatType: ChatTypeHolder = {
      id: 0,
      inline: {
        chat: { translationKey: "chat.type.text", parameters: [0, 2], style: null },
        narration: { translationKey: "chat.type.text.narrate", parameters: [0, 2], style: null },
      },
    }

    const component = formatPlayerChat({
      chatType,
      registry: new RegistryData(),
      sender: "Alice",
      content: "hi",
    })

    expect(component).toMatchObject({ translate: "chat.type.text", with: ["Alice", "hi"] })
  })

  test("player_chat preserves the chat type holder through the codec", () => {
    const value: PlayerChat = {
      globalIndex: 1,
      senderUuid: "00112233-4455-6677-8899-aabbccddeeff",
      index: 0,
      signature: null,
      plainMessage: "hi",
      timestamp: 1n,
      salt: 2n,
      chatType: {
        id: 0,
        inline: {
          chat: { translationKey: "chat.type.text", parameters: [0, 2], style: compound({}) },
          narration: { translationKey: "chat.type.text.narrate", parameters: [0, 2], style: compound({}) },
        },
      },
      networkName: "Alice",
      unsignedContent: null,
    }

    const writer = new Writer()
    new PlayClientboundPlayerChatPacket(value).write(writer)
    const decoded = PlayClientboundPlayerChatPacket.read(new Reader(writer.finish())).data

    expect(decoded.chatType).toEqual(value.chatType)
    expect(decoded.plainMessage).toBe("hi")
  })

  test("preserves packed signatures, filtering and target in player chat", () => {
    const packet = new PlayClientboundPlayerChatPacket({
      globalIndex: 1,
      senderUuid: "00112233-4455-6677-8899-aabbccddeeff",
      index: 2,
      signature: new Uint8Array(256).fill(1),
      plainMessage: "hello",
      timestamp: 100n,
      salt: 200n,
      chatType: { id: 1, inline: null },
      networkName: { text: "Alice" },
      unsignedContent: null,
      previous: [
        { id: 0, signature: new Uint8Array(256).fill(2) },
        { id: 4, signature: null },
      ],
      filterType: 2,
      filterMask: new Uint8Array([5]),
      targetName: { text: "Bob" },
    })
    const decoded = PlayClientboundPlayerChatPacket.fromBuffer(packet.toBuffer())
    expect(decoded.data.previous).toEqual(packet.data.previous)
    expect(decoded.data.filterMask).toEqual(new Uint8Array([5]))
    expect(decoded.data.targetName).toEqual({ text: "Bob" })
    expect(decoded.toBuffer()).toEqual(packet.toBuffer())
  })

  test("preserves player chat session public keys", () => {
    const data = {
      action: 2,
      players: [
        {
          uuid: "00112233-4455-6677-8899-aabbccddeeff",
          chatSession: {
            sessionId: "01020304-0506-0708-090a-0b0c0d0e0f10",
            expiresAt: 123456n,
            publicKey: new Uint8Array([1, 2, 3]),
            signature: new Uint8Array([4, 5, 6]),
          },
        },
      ],
    }
    const packet = new PlayClientboundPlayerInfoUpdatePacket(data)
    const decoded = PlayClientboundPlayerInfoUpdatePacket.fromBuffer(packet.toBuffer())
    expect(decoded.data).toEqual(data)
    expect(decoded.toBuffer()).toEqual(packet.toBuffer())
  })

  test("falls back to the network name when the holder is missing", () => {
    const fallback = formatPlayerChat({
      chatType: { id: 9, inline: null },
      registry: new RegistryData(),
      sender: "Alice",
      content: "hello",
      networkName: "Alice",
      plainMessage: "hello",
    })

    expect(fallback).toBe("Alice")
  })
})

describe("Client chat and death events", () => {
  test("player_chat is rendered with the registered chat type", () => {
    const client = new ClientClass({ host: "localhost" })
    client.state = "play"
    client.registryData.apply({ id: REGISTRY.chatType, entries: [{ key: "minecraft:chat", value: textChatType }] })

    let text = ""
    client.on("message", (event) => {
      if (event.kind === "chat") text = event.text
    })

    receivePacket(
      client,
      new PlayClientboundPlayerChatPacket({
        globalIndex: 1,
        senderUuid: "00112233-4455-6677-8899-aabbccddeeff",
        index: 0,
        signature: null,
        plainMessage: "hello",
        timestamp: 1n,
        salt: 2n,
        chatType: { id: 1, inline: null },
        networkName: "Alice",
        unsignedContent: null,
      }),
    )

    expect(text).toBe("<Alice> hello")
  })

  test("applies byte-oriented filter masks before emitting chat", () => {
    const client = new ClientClass({ host: "localhost" })
    client.state = "play"
    const messages: string[] = []
    client.on("chat", ({ message }) => messages.push(message))
    const packet = new PlayClientboundPlayerChatPacket({
      globalIndex: 1,
      senderUuid: "00112233-4455-6677-8899-aabbccddeeff",
      index: 0,
      signature: null,
      plainMessage: "hello world",
      timestamp: 1n,
      salt: 2n,
      chatType: { id: 1, inline: null },
      networkName: "Alice",
      unsignedContent: null,
      filterType: 2,
      filterMask: new Uint8Array([0b00000010, 0b00000001]),
    })
    receivePacket(client, packet)
    expect(messages).toEqual(["h#llo wo#ld"])
  })

  test("player_combat_kill emits the server death packet", () => {
    const client = new ClientClass({ host: "localhost" })
    client.state = "play"
    const messages: ChatComponent[] = []
    client.on("death", ({ message }) => messages.push(message))

    const message = { text: "Slain by a zombie" }
    const death = new PlayClientboundPlayerCombatKillPacket({ playerId: 1, message })
    receivePacket(client, death)
    receivePacket(client, death)

    expect(messages).toEqual([message, message])
  })

  test("health packets do not synthesize a death packet", () => {
    const client = new ClientClass({ host: "localhost" })
    client.state = "play"
    const messages: ChatComponent[] = []
    client.on("death", ({ message }) => messages.push(message))
    const health: number[] = []
    client.on("health", ({ health: value }) => health.push(value))

    const zeroHealth = new PlayClientboundSetHealthPacket({ health: 0, food: 20, saturation: 5 })
    receivePacket(client, zeroHealth)
    receivePacket(client, zeroHealth)

    expect(messages).toEqual([])
    expect(health).toEqual([0, 0])
  })

  test("renders numeric translate arguments instead of dropping them", () => {
    const component = { translate: "commands.fill.success", with: [4] } as unknown as ChatComponent
    expect(chatToPlain(component)).toBe("Successfully filled 4 block(s)")
  })
})
