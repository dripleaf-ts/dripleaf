import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class PlayServerboundConfigurationAcknowledgedPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 16
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "configuration_acknowledged"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): PlayServerboundConfigurationAcknowledgedPacket {
    return new PlayServerboundConfigurationAcknowledgedPacket(undefined)
  }

  write(_writer: Writer): void {}
}
