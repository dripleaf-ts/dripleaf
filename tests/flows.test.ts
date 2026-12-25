import { describe, expect, test } from "bun:test"
import { OfflineAuth } from "@dripleaf/auth"
import { createServer, type Socket } from "node:net"
import type { AddressInfo } from "node:net"
import {
  FrameDecoder,
  FrameEncoder,
  decodePacket,
  packetClassFor,
  type NbtValue,
  type PacketClass,
  type State,
} from "@dripleaf/protocol"
import { pingServer } from "dripleaf"
import { ConfigurationClientboundCookieRequestPacket } from "dripleaf/packets"
import {
  ConfigurationClientboundStoreCookiePacket,
  ConfigurationClientboundTransferPacket,
  ConfigurationServerboundAcceptCodeOfConductPacket,
  ConfigurationServerboundCookieResponsePacket,
  ConfigurationServerboundSettingsPacket,
  HandshakingServerboundSetProtocolPacket,
  LoginClientboundSuccessPacket,
  LoginServerboundCookieResponsePacket,
  LoginServerboundLoginAcknowledgedPacket,
  LoginServerboundLoginStartPacket,
  PlayServerboundCookieResponsePacket,
  PlayServerboundResourcePackPacket,
  StatusClientboundServerInfoPacket,
} from "dripleaf/packets"
import { Reader, Writer } from "dripleaf/codec"
import { type SendablePacket } from "dripleaf/protocol"
import { ProtocolFlows, ResourcePackStatus, type ProtocolHost } from "../packages/client/src/flows"
import { DialogState, parseDialog } from "../packages/client/src/dialogs"
import { Client } from "../packages/client/src/client"

interface Sent {
  packet: ReturnType<typeof packetClassFor>
  value: unknown
}

function fakeHost(overrides: Partial<ProtocolHost> = {}): { host: ProtocolHost; sent: Sent[] } {
  const sent: Sent[] = []
  const host: ProtocolHost = {
    state: "configuration" as State,
    send(packet: SendablePacket) {
      sent.push({
        packet: packetClassFor(packet.state, packet.direction, packet.id),
        value: packet.data,
      })
    },
    ...overrides,
  }
  return { host, sent }
}

const tag = (value: unknown, type: string): NbtValue => ({ type, value }) as NbtValue
const compound = (value: Record<string, NbtValue>): NbtValue => ({ type: "compound", value })

describe("cookies", () => {
  test("resumes handling after disposal with the same cookie store", () => {
    const { host, sent } = fakeHost()
    const flows = new ProtocolFlows(host)
    const payload = Uint8Array.of(1)
    flows.handle("store_cookie", { key: "session", payload })
    flows.dispose()
    expect(flows.handle("cookie_request", { key: "session" })).toBe(false)
    flows.reset()
    expect(flows.handle("cookie_request", { key: "session" })).toBe(true)
    expect(sent[0]?.value).toEqual({ key: "session", payload })
  })

  test("stores and echoes cookies in configuration", () => {
    const { host, sent } = fakeHost()
    const flows = new ProtocolFlows(host)
    const payload = Uint8Array.from([1, 2, 3])

    expect(flows.handle("store_cookie", { key: "session", payload })).toBe(true)
    expect(flows.cookies.get("session")).toBe(payload)
    expect(flows.handle("cookie_request", { key: "session" })).toBe(true)
    expect(sent[0]?.packet).toBe(ConfigurationServerboundCookieResponsePacket)
    expect(sent[0]?.value).toEqual({ key: "session", payload })

    flows.handle("cookie_request", { key: "missing" })
    expect(sent[1]?.value).toEqual({ key: "missing", payload: null })
  })

  test("uses play and login response packets by state", () => {
    const { host, sent } = fakeHost({ state: "play" })
    const flows = new ProtocolFlows(host)
    flows.handle("cookie_request", { key: "a" })
    expect(sent[0]?.packet).toBe(PlayServerboundCookieResponsePacket)

    host.state = "login"
    flows.handle("cookie_request", { key: "b" })
    expect(sent[1]?.packet).toBe(LoginServerboundCookieResponsePacket)
  })

  test("keeps cookies in the shared config store across flow instances", () => {
    const configStore = new Map<string, Uint8Array>()
    const first = new ProtocolFlows(fakeHost({ configStore }).host)
    first.handle("store_cookie", { key: "token", payload: Uint8Array.from([9]) })

    const { host, sent } = fakeHost({ configStore, state: "configuration" })
    new ProtocolFlows(host).handle("cookie_request", { key: "token" })
    expect(sent[0]?.value).toEqual({ key: "token", payload: Uint8Array.from([9]) })
  })
})

test("status ping rejects when the server closes before pong", async () => {
  const status = new StatusClientboundServerInfoPacket({
    version: { name: "test", protocol: 777 },
    players: { max: 0, online: 0 },
    description: { text: "test" },
  })
  const frame = new FrameEncoder().encode(status.id, status.toBuffer())
  const server = createServer((socket) => {
    socket.once("data", () => socket.end(frame))
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  try {
    const { port } = server.address() as AddressInfo
    await expect(pingServer({ host: "127.0.0.1", port, timeout: 1000 })).rejects.toThrow("before status pong")
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})

describe("resource packs", () => {
  const pack = {
    id: "00000000-0000-0000-0000-000000000001",
    url: "https://example.com/pack.zip",
    hash: "a".repeat(40),
    required: false,
    prompt: null,
  }

  test("accepts and reports downloaded without fetching", () => {
    const seen: unknown[] = []
    const { host, sent } = fakeHost({ state: "configuration", onResourcePack: (p) => seen.push(p) })
    const flows = new ProtocolFlows(host)

    expect(flows.handle("resource_pack_push", pack)).toBe(true)
    expect(sent.map((s) => (s.value as { action: number }).action)).toEqual([
      ResourcePackStatus.accepted,
      ResourcePackStatus.downloaded,
      ResourcePackStatus.successfullyLoaded,
    ])
    expect(seen).toEqual([pack])
    expect(flows.resourcePacks.has(pack.id)).toBe(true)
  })

  test("uses the play packet and clears packs on pop", () => {
    const { host, sent } = fakeHost({ state: "play" })
    const flows = new ProtocolFlows(host)

    flows.handle("resource_pack_push", pack)
    expect(sent[0]?.packet).toBe(PlayServerboundResourcePackPacket)

    flows.handle("resource_pack_pop", { id: pack.id })
    expect(flows.resourcePacks.has(pack.id)).toBe(false)
    flows.handle("resource_pack_push", pack)
    flows.handle("resource_pack_pop", { id: null })
    expect(flows.resourcePacks.size).toBe(0)
  })

  test("delegates resource-pack replies to an explicit handler in configuration and play", () => {
    for (const state of ["configuration", "play"] as const) {
      const { host, sent } = fakeHost({ state })
      let reply!: (status: number) => void
      host.handleResourcePack = (_pack, respond) => {
        reply = respond
      }
      const flows = new ProtocolFlows(host)
      flows.handle("resource_pack_push", pack)
      expect(sent).toHaveLength(0)
      reply(ResourcePackStatus.accepted)
      reply(ResourcePackStatus.failedDownload)
      expect(sent.map((entry) => (entry.value as { action: number }).action)).toEqual([
        ResourcePackStatus.accepted,
        ResourcePackStatus.failedDownload,
      ])
    }
  })
})

describe("transfer and server metadata", () => {
  test("records the transfer and calls the callback", () => {
    const seen: [string, number][] = []
    const { host } = fakeHost({ onTransfer: (h, p) => seen.push([h, p]) })
    const flows = new ProtocolFlows(host)

    expect(flows.handle("transfer", { host: "next.example", port: 25565 })).toBe(true)
    expect(flows.transfer).toEqual({ host: "next.example", port: 25565 })
    expect(seen).toEqual([["next.example", 25565]])
  })

  test("stores links, report details and the code of conduct", () => {
    const { host, sent } = fakeHost()
    const flows = new ProtocolFlows(host)
    const links = [{ kind: 1, text: null, known: 3, link: "https://example.com" }]

    flows.handle("server_links", { links })
    expect(flows.serverLinks).toEqual(links)

    const details = [{ key: "server", value: "1.0" }]
    flows.handle("custom_report_details", { details })
    expect(flows.reportDetails).toEqual(details)

    expect(flows.handle("code_of_conduct", { codeOfConduct: "be nice" })).toBe(true)
    expect(flows.codeOfConduct).toBe("be nice")
    flows.acceptCodeOfConduct()
    expect(sent[0]?.packet).toBe(ConfigurationServerboundAcceptCodeOfConductPacket)
  })
})

describe("client transfer reconnect", () => {
  test("reconnects with intent 3 and reuses cookies", async () => {
    const uuid = "00000000-0000-0000-0000-000000000001"
    const sessionId = "00000000-0000-0000-0000-000000000002"
    const cookie = Uint8Array.from([4, 5, 6])
    const intents: number[] = []
    const sockets = new Set<Socket>()
    let connections = 0
    let settleCookie!: (value: { key: string; payload: Uint8Array | null }) => void
    const gotCookie = new Promise<{ key: string; payload: Uint8Array | null }>((resolve) => {
      settleCookie = resolve
    })

    const server = createServer((socket) => {
      sockets.add(socket)
      socket.on("close", () => sockets.delete(socket))
      const index = connections++
      let phase: "handshake" | "login" | "configuration" = "handshake"
      const send = <D>(PacketClass: PacketClass<D>, value: D): void => {
        const writer = new Writer()
        new PacketClass(value).write(writer)
        socket.write(new FrameEncoder().encode(PacketClass.id, writer.finish()))
      }

      const decoder = new FrameDecoder((frame) => {
        const { id, payload } = decodePacket(frame)
        const reader = new Reader(payload)
        if (phase === "handshake") {
          intents.push(HandshakingServerboundSetProtocolPacket.read(reader).data.nextState)
          phase = "login"
          return
        }
        if (phase === "login") {
          if (id === LoginServerboundLoginStartPacket.id) {
            send(LoginClientboundSuccessPacket, { uuid, username: "Tester", properties: [], sessionId })
          } else if (id === LoginServerboundLoginAcknowledgedPacket.id) {
            phase = "configuration"
            if (index === 0) {
              send(ConfigurationClientboundStoreCookiePacket, { key: "token", payload: cookie })
              send(ConfigurationClientboundTransferPacket, { host: "127.0.0.1", port })
            } else {
              send(ConfigurationClientboundCookieRequestPacket, { key: "token" })
            }
          }
          return
        }
        if (id === ConfigurationServerboundSettingsPacket.id) return
        if (id === ConfigurationServerboundCookieResponsePacket.id)
          settleCookie(ConfigurationServerboundCookieResponsePacket.read(reader).data)
      })
      socket.on("data", (chunk) => decoder.push(Buffer.from(chunk)))
    })

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    const port = (server.address() as AddressInfo).port
    const client = new Client({
      host: "127.0.0.1",
      port,
      auth: new OfflineAuth("Tester"),
      connectTimeout: 2000,
      autoTransferReconnect: true,
    })
    const events: string[] = []
    client.on("transfer", (target) => events.push(`transfer:${target.host}:${target.port}`))
    client.on("reconnect", (target) => events.push(`reconnect:${target.intent}`))
    client.connect().catch(() => {})

    try {
      const response = await Promise.race([
        gotCookie,
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out waiting for cookie")), 4000)),
      ])
      expect(response).toEqual({ key: "token", payload: cookie })
      expect(intents).toEqual([2, 3])
      expect(events).toEqual([`transfer:127.0.0.1:${port}`, "reconnect:3"])
    } finally {
      client.quit()
      for (const socket of sockets) socket.destroy()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
  })
})

describe("dialogs", () => {
  const button = (label: string): NbtValue =>
    compound({
      button: compound({ label: compound({ text: tag(label, "string") }), width: tag(150, "int") }),
      action: compound({ type: tag("minecraft:run_command", "string"), command: tag("/wave", "string") }),
    })

  const dialog = compound({
    type: tag("minecraft:multi_action", "string"),
    title: compound({ text: tag("Choose", "string") }),
    external_title: compound({ translate: tag("menu.title", "string") }),
    can_close_with_escape: tag(0, "byte"),
    pause: tag(1, "byte"),
    after_action: tag("close", "string"),
    body: { type: "list", elementType: 10, value: [compound({ type: tag("minecraft:plain_message", "string") })] },
    actions: { type: "list", elementType: 10, value: [button("Wave"), button("Bye")] },
  })

  test("parses the common fields and buttons", () => {
    const parsed = parseDialog(0, dialog)
    expect(parsed.inline).toBe(true)
    expect(parsed.type).toBe("minecraft:multi_action")
    expect(parsed.titleText).toBe("Choose")
    expect(parsed.canCloseWithEscape).toBe(false)
    expect(parsed.pause).toBe(true)
    expect(parsed.afterAction).toBe("close")
    expect(parsed.body).toHaveLength(1)
    expect(parsed.buttons.map((b) => b.labelText)).toEqual(["Wave", "Bye"])
    expect(parsed.buttons[0]?.width).toBe(150)
  })

  test("tracks show and clear", () => {
    const { host } = fakeHost()
    const flows = new ProtocolFlows(host)

    flows.handle("show_dialog", { id: 0, tag: dialog })
    expect(flows.dialogs.open).toBe(true)
    expect(flows.dialogs.current?.titleText).toBe("Choose")

    expect(flows.handle("clear_dialog", undefined)).toBe(true)
    expect(flows.dialogs.open).toBe(false)
  })

  test("dialog state handles registry references without an inline tag", () => {
    const state = new DialogState()
    const held = state.show(7, null)
    expect(held.id).toBe(7)
    expect(held.inline).toBe(false)
    expect(held.titleText).toBe("")
  })

  test("resolves registry dialogs by 1-based id and clears the registry", () => {
    const { host } = fakeHost()
    const flows = new ProtocolFlows(host)

    flows.setDialogRegistry([compound({}), dialog])
    flows.handle("show_dialog", { id: 2, tag: null })
    expect(flows.dialogs.current?.inline).toBe(false)
    expect(flows.dialogs.current?.id).toBe(2)
    expect(flows.dialogs.current?.titleText).toBe("Choose")

    flows.handle("show_dialog", { id: 1, tag: null })
    expect(flows.dialogs.current?.raw).not.toBeNull()
    expect(flows.dialogs.current?.type).toBeNull()

    flows.handle("show_dialog", { id: 9, tag: null })
    // unknown ids are a no-op: the previous dialog stays open
    expect(flows.dialogs.current?.id).toBe(1)

    flows.setDialogRegistry([])
    flows.handle("show_dialog", { id: 2, tag: null })
    expect(flows.dialogs.current?.id).toBe(1)
  })

  test("inline dialog ignores the registry", () => {
    const { host } = fakeHost()
    const flows = new ProtocolFlows(host)
    flows.setDialogRegistry([compound({})])
    flows.handle("show_dialog", { id: 0, tag: dialog })
    expect(flows.dialogs.current?.inline).toBe(true)
    expect(flows.dialogs.current?.titleText).toBe("Choose")
  })
})

describe("dispose", () => {
  test("stops handling and clears transient state but keeps cookies", () => {
    const { host, sent } = fakeHost()
    const flows = new ProtocolFlows(host)
    flows.handle("store_cookie", { key: "keep", payload: Uint8Array.from([1]) })
    flows.handle("show_dialog", { id: 0, tag: compound({}) })

    flows.dispose()
    expect(flows.cookies.has("keep")).toBe(true)
    expect(flows.dialogs.open).toBe(false)
    expect(flows.handle("cookie_request", { key: "keep" })).toBe(false)
    expect(sent).toHaveLength(0)
  })
})
