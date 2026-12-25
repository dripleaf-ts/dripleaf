import { Reader, Writer, type Vec3 } from "@dripleaf/codec"
import { readItemStack, writeItemStack, type ItemStack } from "@dripleaf/components"

export type ParticlePositionSource =
  | { kind: "block"; position: Vec3 }
  | { kind: "entity"; entityId: number; yOffset: number }

export interface Particle {
  type: number
  blockState?: number
  waterBlocks?: number
  burstImpulseBase?: number
  power?: number
  color?: number
  scale?: number
  from?: number
  to?: number
  roll?: number
  item?: ItemStack | null
  source?: ParticlePositionSource
  ticks?: number
  target?: Vec3
  duration?: number
  delay?: number
}

const blockParticles = new Set([1, 2, 36, 121, 125])
const geyserParticles = new Set([7, 10])
const geyserBaseParticles = new Set([8, 9])
const colorParticles = new Set([28, 46, 52])
const spellParticles = new Set([23, 56])

export function readParticle(reader: Reader): Particle {
  const type = reader.readVarInt()
  if (blockParticles.has(type)) return { type, blockState: reader.readVarInt() }
  if (geyserParticles.has(type)) return { type, waterBlocks: reader.readI32() }
  if (geyserBaseParticles.has(type)) return { type, waterBlocks: reader.readI32(), burstImpulseBase: reader.readF32() }
  if (colorParticles.has(type)) return { type, color: reader.readU32() }
  if (spellParticles.has(type)) return { type, color: reader.readU32(), power: reader.readF32() }

  switch (type) {
    case 15:
      return { type, power: reader.readF32() }
    case 21:
      return { type, color: reader.readU32(), scale: reader.readF32() }
    case 22:
      return { type, from: reader.readU32(), to: reader.readU32(), scale: reader.readF32() }
    case 48:
      return { type, roll: reader.readF32() }
    case 57:
      return { type, item: readItemStack(reader) }
    case 58: {
      const sourceId = reader.readVarInt()
      const source: ParticlePositionSource =
        sourceId === 0
          ? { kind: "block", position: reader.readPosition() }
          : { kind: "entity", entityId: reader.readVarInt(), yOffset: reader.readF32() }
      return { type, source, ticks: reader.readVarInt() }
    }
    case 59:
      return {
        type,
        target: { x: reader.readF64(), y: reader.readF64(), z: reader.readF64() },
        color: reader.readU32(),
        duration: reader.readVarInt(),
      }
    case 115:
      return { type, delay: reader.readVarInt() }
    default:
      return { type }
  }
}

export function writeParticle(writer: Writer, value: Particle): void {
  const { type } = value
  writer.writeVarInt(type)
  if (blockParticles.has(type)) {
    writer.writeVarInt(value.blockState ?? 0)
    return
  }
  if (geyserParticles.has(type)) {
    writer.writeI32(value.waterBlocks ?? 0)
    return
  }
  if (geyserBaseParticles.has(type)) {
    writer.writeI32(value.waterBlocks ?? 0).writeF32(value.burstImpulseBase ?? 0)
    return
  }
  if (colorParticles.has(type)) {
    writer.writeU32(value.color ?? 0)
    return
  }
  if (spellParticles.has(type)) {
    writer.writeU32(value.color ?? 0).writeF32(value.power ?? 1)
    return
  }

  switch (type) {
    case 15:
      writer.writeF32(value.power ?? 1)
      break
    case 21:
      writer.writeU32(value.color ?? 0).writeF32(value.scale ?? 1)
      break
    case 22:
      writer
        .writeU32(value.from ?? 0)
        .writeU32(value.to ?? 0)
        .writeF32(value.scale ?? 1)
      break
    case 48:
      writer.writeF32(value.roll ?? 0)
      break
    case 57:
      writeItemStack(writer, value.item ?? null)
      break
    case 58: {
      const source = value.source
      if (source?.kind === "entity") {
        writer.writeVarInt(1).writeVarInt(source.entityId).writeF32(source.yOffset)
      } else {
        writer.writeVarInt(0)
        writer.writePosition(source?.position ?? { x: 0, y: 0, z: 0 })
      }
      writer.writeVarInt(value.ticks ?? 0)
      break
    }
    case 59: {
      const target = value.target ?? { x: 0, y: 0, z: 0 }
      writer.writeF64(target.x).writeF64(target.y).writeF64(target.z)
      writer.writeU32(value.color ?? 0).writeVarInt(value.duration ?? 0)
      break
    }
    case 115:
      writer.writeVarInt(value.delay ?? 0)
      break
  }
}
