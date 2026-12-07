import { Reader, Writer, readSlot, writeSlot, type ItemStack } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { windowId: number; stateId: number; slot: number; item: ItemStack | null }

export class PlayClientboundContainerSetSlotPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 20
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "container_set_slot"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundContainerSetSlotPacket {
    return new PlayClientboundContainerSetSlotPacket({
      windowId: reader.readVarInt(),
      stateId: reader.readVarInt(),
      slot: reader.readI16(),
      item: readSlot(reader),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.windowId).writeVarInt(this.data.stateId).writeI16(this.data.slot)
    writeSlot(writer, this.data.item)
  }
}
