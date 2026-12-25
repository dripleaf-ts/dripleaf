import { describe, expect, test } from "bun:test"
import { ConfigurationServerboundFinishConfigurationPacket } from "dripleaf/packets"
import {
  ConfigurationServerboundSettingsPacket,
  HandshakingServerboundSetProtocolPacket,
  LoginServerboundLoginStartPacket,
  PlayClientboundKeepAlivePacket,
  PlayServerboundChatCommandPacket,
  PlayServerboundCustomPayloadPacket,
} from "dripleaf/packets"

const uuid = "069a79f4-44e9-4726-a5be-fca90e38aaf5"

const fixtures = [
  {
    name: "handshake set_protocol",
    Class: HandshakingServerboundSetProtocolPacket,
    data: { protocolVersion: 777, serverAddress: "localhost", serverPort: 25565, nextState: 2 },
    hex: "8906096c6f63616c686f737463dd02",
  },
  {
    name: "login start",
    Class: LoginServerboundLoginStartPacket,
    data: { username: "DripleafBot", uuid },
    hex: "0b447269706c656166426f74069a79f444e94726a5befca90e38aaf5",
  },
  {
    name: "configuration settings",
    Class: ConfigurationServerboundSettingsPacket,
    data: {
      locale: "en_us",
      viewDistance: 8,
      chatFlags: 0,
      chatColors: true,
      skinParts: 127,
      mainHand: 1,
      enableTextFiltering: false,
      allowsListing: true,
      particleStatus: 0,
    },
    hex: "05656e5f75730800017f01000100",
  },
  {
    name: "configuration finish ack",
    Class: ConfigurationServerboundFinishConfigurationPacket,
    data: undefined,
    hex: "",
  },
  {
    name: "play chat command",
    Class: PlayServerboundChatCommandPacket,
    data: { command: "say hi" },
    hex: "06736179206869",
  },
  {
    name: "play keep alive",
    Class: PlayClientboundKeepAlivePacket,
    data: { id: 42n },
    hex: "000000000000002a",
  },
  {
    name: "play custom payload",
    Class: PlayServerboundCustomPayloadPacket,
    data: { identifier: "mymod:hello", data: Uint8Array.from([1, 2, 3]) },
    hex: "0b6d796d6f643a68656c6c6f010203",
  },
]

const hex = (bytes: Uint8Array) => [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("")

describe("golden packet vectors", () => {
  for (const fixture of fixtures) {
    test(fixture.name, () => {
      const packet = new fixture.Class(fixture.data as never)
      const bytes = packet.toBuffer()
      expect(hex(bytes)).toBe(fixture.hex)
    })

    test(`${fixture.name} decodes back`, () => {
      const bytes = Uint8Array.from(fixture.hex.match(/.{2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? [])
      const decoded = (fixture.Class as { fromBuffer(bytes: Uint8Array): { data: unknown } }).fromBuffer(bytes)
      expect(decoded.data).toEqual(fixture.data)
    })
  }
})
