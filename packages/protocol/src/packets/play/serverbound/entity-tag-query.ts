import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { transactionId: number; entityId: number }

export class PlayServerboundEntityTagQueryPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 25
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "entity_tag_query"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundEntityTagQueryPacket {
    return new PlayServerboundEntityTagQueryPacket({
      transactionId: reader.readVarInt(),
      entityId: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.transactionId).writeVarInt(this.data.entityId)
  }
}
