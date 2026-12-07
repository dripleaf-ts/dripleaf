import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { slotId: number; containerId: number; newState: boolean }

export class PlayServerboundContainerSlotStateChangedPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 20
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "container_slot_state_changed"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundContainerSlotStateChangedPacket {
    return new PlayServerboundContainerSlotStateChangedPacket({
      slotId: reader.readVarInt(),
      containerId: reader.readVarInt(),
      newState: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.slotId).writeVarInt(this.data.containerId).writeBool(this.data.newState)
  }
}
