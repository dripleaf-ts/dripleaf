import { Reader, Vec3, Writer, readLpVec3, writeLpVec3 } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  entityId: number
  uuid: string
  type: number
  x: number
  y: number
  z: number
  pitch: number
  yaw: number
  headPitch: number
  objectData: number
  velocity: Vec3
}

export class PlayClientboundAddEntityPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 1
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "add_entity"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundAddEntityPacket {
    return new PlayClientboundAddEntityPacket({
      entityId: reader.readVarInt(),
      uuid: reader.readUUID(),
      type: reader.readVarInt(),
      x: reader.readF64(),
      y: reader.readF64(),
      z: reader.readF64(),
      velocity: readLpVec3(reader),
      pitch: (reader.readI8() * 360) / 256,
      yaw: (reader.readI8() * 360) / 256,
      headPitch: (reader.readI8() * 360) / 256,
      objectData: reader.readVarIntSigned(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeUUID(this.data.uuid).writeVarInt(this.data.type)
    writer.writeF64(this.data.x).writeF64(this.data.y).writeF64(this.data.z)
    writeLpVec3(writer, this.data.velocity)
    writer
      .writeI8(Math.round((this.data.pitch * 256) / 360))
      .writeI8(Math.round((this.data.yaw * 256) / 360))
      .writeI8(Math.round((this.data.headPitch * 256) / 360))
      .writeVarInt(this.data.objectData)
  }
}
