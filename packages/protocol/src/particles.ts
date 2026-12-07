import { Reader, Writer, type Vec3 } from "@dripleaf/codec"
import { readItemStack, writeItemStack, type ItemStack } from "@dripleaf/components"

export const PARTICLE_NAMES = [
  "angry_villager",
  "block",
  "block_marker",
  "bubble",
  "sulfur_bubbles",
  "noxious_gas",
  "noxious_gas_cloud",
  "geyser",
  "geyser_base",
  "geyser_poof",
  "geyser_plume",
  "cloud",
  "copper_fire_flame",
  "crit",
  "damage_indicator",
  "dragon_breath",
  "dripping_lava",
  "falling_lava",
  "landing_lava",
  "dripping_water",
  "falling_water",
  "dust",
  "dust_color_transition",
  "effect",
  "elder_guardian",
  "enchanted_hit",
  "enchant",
  "end_rod",
  "entity_effect",
  "explosion_emitter",
  "explosion",
  "gust",
  "small_gust",
  "gust_emitter_large",
  "gust_emitter_small",
  "sonic_boom",
  "falling_dust",
  "firework",
  "fishing",
  "flame",
  "infested",
  "cherry_leaves",
  "pale_oak_leaves",
  "red_poplar_leaves",
  "orange_poplar_leaves",
  "yellow_poplar_leaves",
  "tinted_leaves",
  "sculk_soul",
  "sculk_charge",
  "sculk_charge_pop",
  "soul_fire_flame",
  "soul",
  "flash",
  "happy_villager",
  "composter",
  "heart",
  "instant_effect",
  "item",
  "vibration",
  "trail",
  "pause_mob_growth",
  "reset_mob_growth",
  "item_slime",
  "item_cobweb",
  "item_snowball",
  "large_smoke",
  "lava",
  "mycelium",
  "note",
  "poof",
  "portal",
  "rain",
  "smoke",
  "white_smoke",
  "sneeze",
  "spit",
  "squid_ink",
  "sweep_attack",
  "totem_of_undying",
  "underwater",
  "splash",
  "witch",
  "bubble_pop",
  "current_down",
  "bubble_column_up",
  "nautilus",
  "dolphin",
  "campfire_cosy_smoke",
  "campfire_signal_smoke",
  "dripping_honey",
  "falling_honey",
  "landing_honey",
  "falling_nectar",
  "falling_spore_blossom",
  "ash",
  "crimson_spore",
  "warped_spore",
  "spore_blossom_air",
  "dripping_obsidian_tear",
  "falling_obsidian_tear",
  "landing_obsidian_tear",
  "reverse_portal",
  "white_ash",
  "small_flame",
  "snowflake",
  "dripping_dripstone_lava",
  "falling_dripstone_lava",
  "dripping_dripstone_water",
  "falling_dripstone_water",
  "glow_squid_ink",
  "glow",
  "wax_on",
  "wax_off",
  "electric_spark",
  "scrape",
  "shriek",
  "egg_crack",
  "dust_plume",
  "trial_spawner_detection",
  "trial_spawner_detection_ominous",
  "vault_connection",
  "dust_pillar",
  "ominous_spawning",
  "raid_omen",
  "trial_omen",
  "block_crumble",
  "firefly",
  "sulfur_cube_goo",
] as const

export type ParticleName = (typeof PARTICLE_NAMES)[number]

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

export function particleName(type: number): ParticleName | undefined {
  return PARTICLE_NAMES[type]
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
