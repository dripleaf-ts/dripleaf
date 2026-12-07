import { Reader, Writer, readSlot, writeSlot, type ItemStack } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { slotId: number; item: ItemStack | null }

export class PlayClientboundSetPlayerInventoryPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 110
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_player_inventory"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetPlayerInventoryPacket {
    return new PlayClientboundSetPlayerInventoryPacket({ slotId: reader.readVarInt(), item: readSlot(reader) })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.slotId)
    writeSlot(writer, this.data.item)
  }
}
