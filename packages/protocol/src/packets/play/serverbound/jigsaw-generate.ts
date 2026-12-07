import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { position: Vec3; levels: number; keepJigsaws: boolean }

export class PlayServerboundJigsawGeneratePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 27
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "jigsaw_generate"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundJigsawGeneratePacket {
    return new PlayServerboundJigsawGeneratePacket({
      position: reader.readPosition(),
      levels: reader.readVarInt(),
      keepJigsaws: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writePosition(this.data.position).writeVarInt(this.data.levels).writeBool(this.data.keepJigsaws)
  }
}
