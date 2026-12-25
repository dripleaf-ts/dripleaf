import { describe, expect, test } from "bun:test"
import { OfflineAuth } from "dripleaf"
import { Client } from "@dripleaf/client"
import { PlayClientboundKeepAlivePacket, PlayClientboundSetSimulationDistancePacket } from "dripleaf/packets"
import { Writer } from "dripleaf/codec"

function deliver(client: Client, frame: Uint8Array): void {
  client.receive(frame)
}

describe("typed packet events", () => {
  test("packet event delivers typed instances", () => {
    const client = new Client({ host: "localhost", auth: new OfflineAuth("TypedBot") })
    client.state = "play"
    const seen: bigint[] = []
    client.on("packet", (packet) => {
      if (packet instanceof PlayClientboundKeepAlivePacket) seen.push(packet.data.id)
    })

    const writer = new Writer()
    writer.writeVarInt(PlayClientboundKeepAlivePacket.id)
    writer.writeI64(42n)
    deliver(client, writer.finish())

    expect(seen).toEqual([42n])
  })

  test("packet event ignores other packet classes", () => {
    const client = new Client({ host: "localhost", auth: new OfflineAuth("TypedBot") })
    client.state = "play"
    let calls = 0
    client.on("packet", (packet) => {
      if (packet instanceof PlayClientboundKeepAlivePacket) calls++
    })

    const writer = new Writer()
    writer.writeVarInt(PlayClientboundKeepAlivePacket.id + 1)
    writer.writeVarInt(0)
    deliver(client, writer.finish())

    expect(calls).toBe(0)
  })

  test("dispatches the simulation distance packet to the high-level event", () => {
    const client = new Client({ host: "localhost", auth: new OfflineAuth("TypedBot") })
    client.state = "play"
    const distances: number[] = []
    client.on("simulationDistance", ({ distance }) => distances.push(distance))

    const packet = new PlayClientboundSetSimulationDistancePacket({ distance: 6 })
    const writer = new Writer().writeVarInt(packet.id)
    packet.write(writer)
    deliver(client, writer.finish())

    expect(distances).toEqual([6])
  })
})
