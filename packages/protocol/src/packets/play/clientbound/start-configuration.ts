import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class PlayClientboundStartConfigurationPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 120
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "start_configuration"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): PlayClientboundStartConfigurationPacket {
    return new PlayClientboundStartConfigurationPacket(undefined)
  }

  write(_writer: Writer): void {}
}
