import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class ConfigurationClientboundResetChatPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 6
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "reset_chat"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): ConfigurationClientboundResetChatPacket {
    return new ConfigurationClientboundResetChatPacket(undefined)
  }

  write(_writer: Writer): void {}
}
