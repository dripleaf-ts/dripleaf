import { Reader, Vec3, Writer, readParticle, writeParticle, type Particle } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  particle: Particle
  overrideLimiter: boolean
  alwaysShow: boolean
  pos: Vec3
  xDist: number
  yDist: number
  zDist: number
  xMaxSpeed: number
  yMaxSpeed: number
  zMaxSpeed: number
  count: number
  randomizationKind: number
}

export class PlayClientboundLevelParticlesPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 48
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "level_particles"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundLevelParticlesPacket {
    return new PlayClientboundLevelParticlesPacket({
      particle: readParticle(reader),
      overrideLimiter: reader.readBool(),
      alwaysShow: reader.readBool(),
      pos: { x: reader.readF64(), y: reader.readF64(), z: reader.readF64() },
      xDist: reader.readF32(),
      yDist: reader.readF32(),
      zDist: reader.readF32(),
      xMaxSpeed: reader.readF32(),
      yMaxSpeed: reader.readF32(),
      zMaxSpeed: reader.readF32(),
      count: reader.readVarInt(),
      randomizationKind: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writeParticle(writer, this.data.particle)
    writer.writeBool(this.data.overrideLimiter).writeBool(this.data.alwaysShow)
    writer.writeF64(this.data.pos.x).writeF64(this.data.pos.y).writeF64(this.data.pos.z)
    writer.writeF32(this.data.xDist).writeF32(this.data.yDist).writeF32(this.data.zDist)
    writer.writeF32(this.data.xMaxSpeed).writeF32(this.data.yMaxSpeed).writeF32(this.data.zMaxSpeed)
    writer.writeVarInt(this.data.count).writeVarInt(this.data.randomizationKind)
  }
}
