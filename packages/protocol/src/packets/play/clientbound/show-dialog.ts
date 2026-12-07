import { Reader, Writer, readDialogHolder, writeDialogHolder, type DialogHolder } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = DialogHolder

export class PlayClientboundShowDialogPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 143
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "show_dialog"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundShowDialogPacket {
    return new PlayClientboundShowDialogPacket(readDialogHolder(reader))
  }

  write(writer: Writer): void {
    writeDialogHolder(writer, this.data)
  }
}
