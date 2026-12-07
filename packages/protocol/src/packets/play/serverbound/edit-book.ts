import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { slot: number; pages: string[]; title: string | null }

export class PlayServerboundEditBookPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 24
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "edit_book"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundEditBookPacket {
    return new PlayServerboundEditBookPacket({
      slot: reader.readVarInt(),
      pages: readArray(reader, (rr) => rr.readString()),
      title: reader.readBool() ? reader.readString() : null,
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.slot)
    writeArray(writer, this.data.pages, (ww, page) => ww.writeString(page))
    writer.writeBool(this.data.title !== null)
    if (this.data.title !== null) writer.writeString(this.data.title)
  }
}
