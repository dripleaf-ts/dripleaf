import { Reader, Vec3, Writer, readLpVec3, writeLpVec3 } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; velocity: Vec3 }

export class PlayClientboundSetEntityMotionPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 103
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_entity_motion"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetEntityMotionPacket {
    return new PlayClientboundSetEntityMotionPacket({ entityId: reader.readVarInt(), velocity: readLpVec3(reader) })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId)
    writeLpVec3(writer, this.data.velocity)
  }
}
