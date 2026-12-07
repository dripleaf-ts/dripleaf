import { Reader, Writer, readSlot, writeSlot, type ItemStack } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { item: ItemStack | null }

export class PlayClientboundSetCursorItemPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 98
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_cursor_item"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetCursorItemPacket {
    return new PlayClientboundSetCursorItemPacket({ item: readSlot(reader) })
  }

  write(writer: Writer): void {
    writeSlot(writer, this.data.item)
  }
}
