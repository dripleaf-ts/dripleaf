import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class PlayServerboundClientTickEndPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 13
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "client_tick_end"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): PlayServerboundClientTickEndPacket {
    return new PlayServerboundClientTickEndPacket(undefined)
  }

  write(_writer: Writer): void {}
}
