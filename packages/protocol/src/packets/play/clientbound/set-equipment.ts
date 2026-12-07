import { Reader, Writer, readSlot, writeSlot, type EquipmentEntry } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; equipment: EquipmentEntry[] }

export class PlayClientboundSetEquipmentPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 104
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_equipment"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetEquipmentPacket {
    const entityId = reader.readVarInt()
    const equipment: EquipmentEntry[] = []
    for (;;) {
      const byte = reader.readU8()
      equipment.push({ slot: byte & 0x7f, item: readSlot(reader) })
      if ((byte & 0x80) === 0) break
    }
    return new PlayClientboundSetEquipmentPacket({ entityId, equipment })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId)
    this.data.equipment.forEach((entry, index) => {
      writer.writeU8(entry.slot | (index < this.data.equipment.length - 1 ? 0x80 : 0))
      writeSlot(writer, entry.item)
    })
  }
}
