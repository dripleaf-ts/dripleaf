import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { transactionId: number; position: Vec3 }

export class PlayServerboundBlockEntityTagQueryPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 2
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "block_entity_tag_query"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundBlockEntityTagQueryPacket {
    return new PlayServerboundBlockEntityTagQueryPacket({
      transactionId: reader.readVarInt(),
      position: reader.readPosition(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.transactionId).writePosition(this.data.position)
  }
}
