import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; includeData: boolean }

export class PlayServerboundPickItemFromEntityPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 37
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "pick_item_from_entity"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundPickItemFromEntityPacket {
    return new PlayServerboundPickItemFromEntityPacket({
      entityId: reader.readVarInt(),
      includeData: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeBool(this.data.includeData)
  }
}
