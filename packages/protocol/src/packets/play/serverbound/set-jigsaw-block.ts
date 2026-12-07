import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  position: Vec3
  name: string
  target: string
  pool: string
  finalState: string
  joint: string
  selectionPriority: number
  placementPriority: number
}

export class PlayServerboundSetJigsawBlockPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 59
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "set_jigsaw_block"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSetJigsawBlockPacket {
    return new PlayServerboundSetJigsawBlockPacket({
      position: reader.readPosition(),
      name: reader.readString(),
      target: reader.readString(),
      pool: reader.readString(),
      finalState: reader.readString(),
      joint: reader.readString(),
      selectionPriority: reader.readVarInt(),
      placementPriority: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer
      .writePosition(this.data.position)
      .writeString(this.data.name)
      .writeString(this.data.target)
      .writeString(this.data.pool)
    writer.writeString(this.data.finalState).writeString(this.data.joint)
    writer.writeVarInt(this.data.selectionPriority).writeVarInt(this.data.placementPriority)
  }
}
