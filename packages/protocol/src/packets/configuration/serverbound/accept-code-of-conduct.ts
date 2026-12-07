import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class ConfigurationServerboundAcceptCodeOfConductPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 9
  static readonly state = "configuration" as const
  static readonly direction = "toServer" as const
  static readonly name = "accept_code_of_conduct"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): ConfigurationServerboundAcceptCodeOfConductPacket {
    return new ConfigurationServerboundAcceptCodeOfConductPacket(undefined)
  }

  write(_writer: Writer): void {}
}
