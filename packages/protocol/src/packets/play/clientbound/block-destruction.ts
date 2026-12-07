import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; position: Vec3; progress: number }

export class PlayClientboundBlockDestructionPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 5
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "block_destruction"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundBlockDestructionPacket {
    return new PlayClientboundBlockDestructionPacket({
      entityId: reader.readVarInt(),
      position: reader.readPosition(),
      progress: reader.readU8(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writePosition(this.data.position).writeU8(this.data.progress)
  }
}
