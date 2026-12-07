import {
  Reader,
  Vec3,
  Writer,
  readArray,
  readParticle,
  readSoundEventHolder,
  writeArray,
  writeParticle,
  writeSoundEventHolder,
  type Particle,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  center: Vec3
  radius: number
  blockCount: number
  playerKnockback: Vec3 | null
  explosionParticle: Particle
  explosionSound: number | { location: string; fixedRange: number | null }
  blockParticles: { particle: Particle; scaling: number; speed: number; weight: number }[]
  playSound: boolean
}

export class PlayClientboundExplodePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 36
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "explode"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundExplodePacket {
    return new PlayClientboundExplodePacket({
      center: { x: reader.readF64(), y: reader.readF64(), z: reader.readF64() },
      radius: reader.readF32(),
      blockCount: reader.readI32(),
      playerKnockback: reader.readBool() ? { x: reader.readF64(), y: reader.readF64(), z: reader.readF64() } : null,
      explosionParticle: readParticle(reader),
      explosionSound: readSoundEventHolder(reader),
      blockParticles: readArray(reader, (rr) => ({
        particle: readParticle(rr),
        scaling: rr.readF32(),
        speed: rr.readF32(),
        weight: rr.readVarInt(),
      })),
      playSound: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writeF64(this.data.center.x).writeF64(this.data.center.y).writeF64(this.data.center.z)
    writer.writeF32(this.data.radius).writeI32(this.data.blockCount)
    writer.writeBool(this.data.playerKnockback !== null)
    if (this.data.playerKnockback)
      writer
        .writeF64(this.data.playerKnockback.x)
        .writeF64(this.data.playerKnockback.y)
        .writeF64(this.data.playerKnockback.z)
    writeParticle(writer, this.data.explosionParticle)
    writeSoundEventHolder(writer, this.data.explosionSound)
    writeArray(writer, this.data.blockParticles, (ww, info) => {
      writeParticle(ww, info.particle)
      ww.writeF32(info.scaling).writeF32(info.speed).writeVarInt(info.weight)
    })
    writer.writeBool(this.data.playSound)
  }
}
