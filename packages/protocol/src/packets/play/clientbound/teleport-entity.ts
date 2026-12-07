import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  entityId: number
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  yaw: number
  pitch: number
  flags: number
  onGround: boolean
}

export class PlayClientboundTeleportEntityPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 128
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "teleport_entity"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundTeleportEntityPacket {
    return new PlayClientboundTeleportEntityPacket({
      entityId: reader.readVarInt(),
      x: reader.readF64(),
      y: reader.readF64(),
      z: reader.readF64(),
      dx: reader.readF64(),
      dy: reader.readF64(),
      dz: reader.readF64(),
      yaw: reader.readF32(),
      pitch: reader.readF32(),
      flags: reader.readU32(),
      onGround: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeF64(this.data.x).writeF64(this.data.y).writeF64(this.data.z)
    writer
      .writeF64(this.data.dx)
      .writeF64(this.data.dy)
      .writeF64(this.data.dz)
      .writeF32(this.data.yaw)
      .writeF32(this.data.pitch)
      .writeU32(this.data.flags)
      .writeBool(this.data.onGround)
  }
}
