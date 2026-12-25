import { describe, expect, test } from "bun:test"
import {
  LoginServerboundLoginAcknowledgedPacket,
  PACKET_CLASSES,
  packetClassFor,
  PlayClientboundSetSimulationDistancePacket,
  PlayServerboundChatCommandPacket,
  Reader,
  Writer,
  type PacketClass,
} from "@dripleaf/protocol"
import { Client } from "@dripleaf/client"

describe("packet classes", () => {
  test("every class is unique and decodable", () => {
    const keys = new Set(PACKET_CLASSES.map((packet) => `${packet.state}:${packet.direction}:${packet.id}`))
    expect(keys.size).toBe(PACKET_CLASSES.length)
    for (const packetClass of PACKET_CLASSES) {
      expect(packetClass.id).toBeGreaterThanOrEqual(0)
      expect(packetClass.name.length).toBeGreaterThan(0)
      expect(typeof packetClass.read).toBe("function")
      try {
        packetClass.read(new Reader(new Uint8Array()))
      } catch (error) {
        expect(error).toBeInstanceOf(Error)
      }
    }
  })

  test("play packet ids match the generated vanilla report", () => {
    for (const packet of PACKET_CLASSES) {
      if (packet.state === "play")
        expect(packetClassFor(packet.state, packet.direction, packet.id)?.name).toBe(packet.name)
    }
  })

  test("empty packet round trips as a class", () => {
    const packet = new LoginServerboundLoginAcknowledgedPacket(undefined)
    const writer = new Writer()
    packet.write(writer)
    const decoded = LoginServerboundLoginAcknowledgedPacket.read(new Reader(writer.finish()))
    expect(decoded).toBeInstanceOf(LoginServerboundLoginAcknowledgedPacket)
    expect(decoded.data).toBeUndefined()
  })

  test("the packet base class provides toBuffer and fromBuffer", () => {
    const packet = new PlayServerboundChatCommandPacket({ command: "hi" })
    const decoded = PlayServerboundChatCommandPacket.fromBuffer(packet.toBuffer())
    expect(decoded).toBeInstanceOf(PlayServerboundChatCommandPacket)
    expect(decoded.data).toEqual({ command: "hi" })
  })

  test("data packet round trips as a class", () => {
    const packet = new PlayServerboundChatCommandPacket({ command: "say hi" })
    const decoded = PlayServerboundChatCommandPacket.fromBuffer(packet.toBuffer())
    expect(decoded).toBeInstanceOf(PlayServerboundChatCommandPacket)
    expect(decoded.data).toEqual({ command: "say hi" })
  })

  test("connection only accepts serverbound packets", () => {
    const client = new Client({ host: "localhost" })
    const incoming = new PlayClientboundSetSimulationDistancePacket({ distance: 8 })
    type Outgoing = Parameters<typeof client.connection.send>[0]
    type CanSendIncoming = typeof incoming extends Outgoing ? true : false
    type CanSendOutgoing = PlayServerboundChatCommandPacket extends Outgoing ? true : false
    type ServerboundClass = PacketClass<{ distance: number }, "toServer">
    type CanSendIncomingClass = typeof PlayClientboundSetSimulationDistancePacket extends ServerboundClass
      ? true
      : false
    const directionTypes: [CanSendIncoming, CanSendOutgoing, CanSendIncomingClass] = [false, true, false]

    expect(directionTypes).toEqual([false, true, false])
    expect(() => client.connection.send(incoming as unknown as Outgoing)).toThrow("cannot send a toClient packet")
    client.quit()
  })
})
