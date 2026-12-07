import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class PlayClientboundClearDialogPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 142
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "clear_dialog"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): PlayClientboundClearDialogPacket {
    return new PlayClientboundClearDialogPacket(undefined)
  }

  write(_writer: Writer): void {}
}
