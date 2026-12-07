import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class ConfigurationServerboundFinishConfigurationPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 3
  static readonly state = "configuration" as const
  static readonly direction = "toServer" as const
  static readonly name = "finish_configuration"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): ConfigurationServerboundFinishConfigurationPacket {
    return new ConfigurationServerboundFinishConfigurationPacket(undefined)
  }

  write(_writer: Writer): void {}
}
