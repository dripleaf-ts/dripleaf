import { describe, expect, test } from "bun:test"
import { OfflineAuth } from "dripleaf"
import { Client } from "@dripleaf/client"
import { PlayClientboundResourcePackPushPacket, PlayServerboundResourcePackPacket } from "dripleaf/packets"
import { Writer } from "dripleaf/codec"
import { type SendablePacket } from "dripleaf/protocol"
import { ResourcePackStatus } from "@dripleaf/client"

describe("resource pack requests", () => {
  test("acknowledges without downloading and emits the request", () => {
    const client = new Client({ host: "localhost", auth: new OfflineAuth("PackBot") })
    client.state = "play"
    const sent: SendablePacket[] = []
    client.connection.send = (packet) => void sent.push(packet)
    const seen: unknown[] = []
    client.on("resourcePack", (pack) => seen.push(pack))

    const data = {
      id: "00000000-0000-0000-0000-000000000001",
      url: "https://example.com/pack.zip",
      hash: "a".repeat(40),
      required: true,
      prompt: null,
    }
    const packet = new PlayClientboundResourcePackPushPacket(data)
    const writer = new Writer()
    writer.writeVarInt(PlayClientboundResourcePackPushPacket.id).writeBytes(packet.toBuffer())
    client.receive(writer.finish())

    expect(seen).toEqual([data])
    expect(sent.map((p) => p.data)).toEqual([
      { id: data.id, action: ResourcePackStatus.accepted },
      { id: data.id, action: ResourcePackStatus.downloaded },
      { id: data.id, action: ResourcePackStatus.successfullyLoaded },
    ])
    expect(sent[0]).toBeInstanceOf(PlayServerboundResourcePackPacket)
  })

  test("lets an explicit client handler defer and fail a pack", () => {
    let reply!: (status: number) => void
    const client = new Client({
      host: "localhost",
      resourcePackHandler: (_pack, respond) => {
        reply = respond
      },
    })
    client.state = "play"
    const sent: SendablePacket[] = []
    client.connection.send = (packet) => void sent.push(packet)
    const packet = new PlayClientboundResourcePackPushPacket({
      id: "00000000-0000-0000-0000-000000000001",
      url: "https://example.com/pack.zip",
      hash: "a".repeat(40),
      required: false,
      prompt: null,
    })
    const writer = new Writer()
    writer.writeVarInt(PlayClientboundResourcePackPushPacket.id).writeBytes(packet.toBuffer())
    client.receive(writer.finish())
    expect(sent).toHaveLength(0)
    reply(ResourcePackStatus.failedDownload)
    expect(sent.map((entry) => entry.data)).toEqual([{ id: packet.data.id, action: ResourcePackStatus.failedDownload }])
    client.quit()
  })
})
