import { Reader, Writer, readSlot, writeSlot, type ItemStack } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { slot: number; item: ItemStack | null }

export class PlayServerboundSetCreativeModeSlotPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 57
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "set_creative_mode_slot"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSetCreativeModeSlotPacket {
    return new PlayServerboundSetCreativeModeSlotPacket({ slot: reader.readI16(), item: readSlot(reader) })
  }

  write(writer: Writer): void {
    writer.writeI16(this.data.slot)
    writeSlot(writer, this.data.item)
  }
}
