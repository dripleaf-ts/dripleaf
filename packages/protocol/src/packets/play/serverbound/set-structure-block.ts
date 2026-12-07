import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  position: Vec3
  updateType: number
  mode: number
  name: string
  offset: { x: number; y: number; z: number }
  size: { x: number; y: number; z: number }
  mirror: number
  rotation: number
  data: string
  integrity: number
  seed: bigint
  flags: number
}

export class PlayServerboundSetStructureBlockPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 60
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "set_structure_block"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSetStructureBlockPacket {
    return new PlayServerboundSetStructureBlockPacket({
      position: reader.readPosition(),
      updateType: reader.readVarInt(),
      mode: reader.readVarInt(),
      name: reader.readString(),
      offset: { x: reader.readU8(), y: reader.readU8(), z: reader.readU8() },
      size: { x: reader.readU8(), y: reader.readU8(), z: reader.readU8() },
      mirror: reader.readVarInt(),
      rotation: reader.readVarInt(),
      data: reader.readString(),
      integrity: reader.readF32(),
      seed: reader.readVarLong(),
      flags: reader.readU8(),
    })
  }

  write(writer: Writer): void {
    writer
      .writePosition(this.data.position)
      .writeVarInt(this.data.updateType)
      .writeVarInt(this.data.mode)
      .writeString(this.data.name)
    writer.writeU8(this.data.offset.x).writeU8(this.data.offset.y).writeU8(this.data.offset.z)
    writer.writeU8(this.data.size.x).writeU8(this.data.size.y).writeU8(this.data.size.z)
    writer.writeVarInt(this.data.mirror).writeVarInt(this.data.rotation).writeString(this.data.data)
    writer.writeF32(this.data.integrity).writeVarLong(this.data.seed).writeU8(this.data.flags)
  }
}
