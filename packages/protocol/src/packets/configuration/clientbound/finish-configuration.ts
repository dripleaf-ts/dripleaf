import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class ConfigurationClientboundFinishConfigurationPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 3
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "finish_configuration"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): ConfigurationClientboundFinishConfigurationPacket {
    return new ConfigurationClientboundFinishConfigurationPacket(undefined)
  }

  write(_writer: Writer): void {}
}
