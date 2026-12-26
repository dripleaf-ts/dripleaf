import { Reader, Writer, readArray, readSlot, writeArray, writeSlot, type ItemStack } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { windowId: number; stateId: number; slots: (ItemStack | null)[]; carriedItem: ItemStack | null }

export class PlayClientboundContainerSetContentPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 18
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "container_set_content"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundContainerSetContentPacket {
    return new PlayClientboundContainerSetContentPacket({
      windowId: reader.readVarInt(),
      stateId: reader.readVarInt(),
      slots: readArray(reader, readSlot),
      carriedItem: readSlot(reader),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.windowId).writeVarInt(this.data.stateId)
    writeArray(writer, this.data.slots, writeSlot)
    writeSlot(writer, this.data.carriedItem)
  }
}
