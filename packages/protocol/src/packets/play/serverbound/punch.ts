import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class PlayServerboundPunchPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 46
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "punch"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): PlayServerboundPunchPacket {
    return new PlayServerboundPunchPacket(undefined)
  }

  write(_writer: Writer): void {}
}
