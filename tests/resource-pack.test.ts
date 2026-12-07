import { describe, expect, test } from "bun:test"
import {
  Client,
  PlayClientboundResourcePackPushPacket,
  OfflineAuth,
  PlayServerboundResourcePackPacket,
  Writer,
  type SendablePacket,
} from "dripleaf"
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
})
