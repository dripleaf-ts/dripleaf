import { Reader, Writer } from "@dripleaf/codec"
import { writeDataComponentPatch, type DataComponentPatch, type ItemStack } from "./components"
import { ComponentTypes } from "@dripleaf/registry"

let table: Uint32Array | undefined

function crc32cTable(): Uint32Array {
  if (table) return table
  const next = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0x82f63b78 ^ (c >>> 1) : c >>> 1
    next[n] = c >>> 0
  }
  table = next
  return next
}

export function crc32c(bytes: Uint8Array, seed = 0): number {
  const lookup = crc32cTable()
  let crc = (seed ^ 0xffffffff) >>> 0
  for (const byte of bytes) crc = lookup[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export interface HashedComponent {
  kind: number
  checksum: number
}

export interface HashedPatch {
  added: HashedComponent[]
  removed: number[]
}

export interface HashedStack {
  kind: number
  count: number
  added: HashedComponent[]
  removed: number[]
}

export interface StackLike {
  id: number
  count: number
  patch?: DataComponentPatch
}

const TAG_BYTE = 6
const TAG_SHORT = 7
const TAG_INT = 8
const TAG_LONG = 9
const TAG_FLOAT = 10
const TAG_DOUBLE = 11
const TAG_STRING = 12
const TAG_BOOLEAN = 13

class Bytes {
  private readonly out: number[] = []

  u8(...values: number[]): this {
    for (const value of values) this.out.push(value & 0xff)
    return this
  }

  u16(value: number): this {
    return this.u8(value, value >>> 8)
  }

  u32(value: number): this {
    return this.u8(value, value >>> 8, value >>> 16, value >>> 24)
  }

  i16(value: number): this {
    return this.u16(value & 0xffff)
  }

  i32(value: number): this {
    return this.u32(value >>> 0)
  }

  i64(value: bigint): this {
    const v = BigInt.asUintN(64, value)
    for (let shift = 0n; shift < 64n; shift += 8n) this.out.push(Number((v >> shift) & 0xffn))
    return this
  }

  f32(value: number): this {
    const buffer = new ArrayBuffer(4)
    new DataView(buffer).setFloat32(0, value, true)
    return this.raw(new Uint8Array(buffer))
  }

  f64(value: number): this {
    const buffer = new ArrayBuffer(8)
    new DataView(buffer).setFloat64(0, value, true)
    return this.raw(new Uint8Array(buffer))
  }

  raw(value: Uint8Array): this {
    for (const byte of value) this.out.push(byte)
    return this
  }

  finish(): Uint8Array {
    return Uint8Array.from(this.out)
  }
}

function numberChecksum(tag: number, value: number | bigint): number {
  const bytes = new Bytes().u8(tag)
  switch (tag) {
    case TAG_BYTE:
      bytes.u8(Number(value) & 0xff)
      break
    case TAG_SHORT:
      bytes.i16(Number(value))
      break
    case TAG_INT:
      bytes.i32(Number(value))
      break
    case TAG_LONG:
      bytes.i64(BigInt(value))
      break
    case TAG_FLOAT:
      bytes.f32(Number(value))
      break
    case TAG_DOUBLE:
      bytes.f64(Number(value))
      break
  }
  return crc32c(bytes.finish())
}

export const emptyChecksum = crc32c(Uint8Array.from([1]))
export const emptyMapChecksum = crc32c(Uint8Array.from([2, 3]))

function booleanChecksum(value: boolean): number {
  return crc32c(Uint8Array.from([TAG_BOOLEAN, value ? 1 : 0]))
}

function stringChecksum(value: string): number {
  const units: number[] = []
  for (let i = 0; i < value.length; i++) units.push(value.charCodeAt(i))
  const bytes = new Bytes().u8(TAG_STRING).u32(units.length)
  for (const unit of units) bytes.u16(unit)
  return crc32c(bytes.finish())
}

function listChecksum(items: readonly number[]): number {
  const bytes = new Bytes().u8(4)
  for (const item of items) bytes.u32(item)
  bytes.u8(5)
  return crc32c(bytes.finish())
}

function mapChecksum(pairs: readonly (readonly [number, number])[]): number {
  const sorted = [...pairs].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const bytes = new Bytes().u8(2)
  for (const [key, value] of sorted) bytes.u32(key).u32(value)
  bytes.u8(3)
  return crc32c(bytes.finish())
}

function intChecksum(value: number): number {
  return numberChecksum(TAG_INT, value)
}

function floatChecksum(value: number): number {
  return numberChecksum(TAG_FLOAT, value)
}

function field(key: string, value: number): readonly [number, number] {
  return [stringChecksum(key), value]
}

function structChecksum(fields: readonly (readonly [number, number])[]): number {
  return mapChecksum(fields)
}

function identifierChecksum(value: string): number {
  return stringChecksum(value.includes(":") ? value : `minecraft:${value}`)
}

function textChecksum(value: unknown): number | undefined {
  if (value === null || value === undefined) return emptyChecksum
  if (typeof value === "string") return stringChecksum(value)
  if (typeof value !== "object") return undefined
  const tag = value as { type?: string; value?: unknown }
  if (tag.type === "string" && typeof tag.value === "string") return stringChecksum(tag.value)
  if (tag.type === "compound" && tag.value && typeof tag.value === "object") {
    const entries = Object.entries(tag.value as Record<string, unknown>)
    if (entries.length === 1 && entries[0]![0] === "text") {
      const text = entries[0]![1] as { type?: string; value?: unknown }
      if (text?.type === "string" && typeof text.value === "string") return stringChecksum(text.value)
    }
  }
  return undefined
}

const INT_COMPONENTS = new Set([
  "max_stack_size",
  "max_damage",
  "damage",
  "ominous_bottle_amplifier",
  "map_id",
  "dyed_color",
  "additional_trade_cost",
  "enchantable",
  "repair_cost",
])

const FLOAT_COMPONENTS = new Set(["minimum_attack_charge", "potion_duration_scale"])

const UNIT_COMPONENTS = new Set(["unbreakable", "creative_slot_lock", "intangible_projectile", "glider", "waxed"])

const STRING_ENUMS = new Set([
  "rarity",
  "map_post_processing",
  "dye",
  "base_color",
  "sheep/color",
  "shulker/color",
  "cat/collar",
  "wolf/collar",
  "fox/variant",
  "salmon/size",
  "parrot/variant",
  "tropical_fish/pattern",
  "tropical_fish/base_color",
  "tropical_fish/pattern_color",
  "mooshroom/variant",
  "rabbit/variant",
  "horse/variant",
  "llama/variant",
  "axolotl/variant",
  "cushion/color",
])

function customModelDataChecksum(value: unknown): number | undefined {
  const data = value as {
    floats?: number[]
    flags?: boolean[]
    strings?: string[]
    colors?: number[]
  } | null
  if (!data) return undefined
  const fields: (readonly [number, number])[] = []
  const floats = data.floats ?? []
  const flags = data.flags ?? []
  const strings = data.strings ?? []
  const colors = data.colors ?? []
  if (floats.length) fields.push(field("floats", listChecksum(floats.map(floatChecksum))))
  if (flags.length) fields.push(field("flags", listChecksum(flags.map(booleanChecksum))))
  if (strings.length) fields.push(field("strings", listChecksum(strings.map(stringChecksum))))
  if (colors.length) fields.push(field("colors", listChecksum(colors.map(intChecksum))))
  return structChecksum(fields)
}

function foodChecksum(value: unknown): number | undefined {
  const food = value as { nutrition?: number; saturation?: number; canAlwaysEat?: boolean } | null
  if (!food) return undefined
  const fields = [
    field("nutrition", intChecksum(food.nutrition ?? 0)),
    field("saturation", floatChecksum(food.saturation ?? 0)),
  ]
  if (food.canAlwaysEat) fields.push(field("can_always_eat", booleanChecksum(true)))
  return structChecksum(fields)
}

function useCooldownChecksum(value: unknown): number | undefined {
  const cooldown = value as { seconds?: number; cooldownGroup?: string | null } | null
  if (!cooldown) return undefined
  const fields = [field("seconds", floatChecksum(cooldown.seconds ?? 0))]
  if (cooldown.cooldownGroup) fields.push(field("cooldown_group", stringChecksum(cooldown.cooldownGroup)))
  return structChecksum(fields)
}

function tooltipDisplayChecksum(value: unknown): number | undefined {
  const display = value as { hideTooltip?: boolean; hiddenComponents?: number[] } | null
  if (!display) return undefined
  const fields: (readonly [number, number])[] = []
  if (display.hideTooltip) fields.push(field("hide_tooltip", booleanChecksum(true)))
  const hidden = display.hiddenComponents ?? []
  if (hidden.length) {
    fields.push(
      field(
        "hidden_components",
        listChecksum(
          hidden.map((id) => {
            const name = ComponentTypes.byId[id]?.name ?? String(id)
            return stringChecksum(name.includes(":") ? name : `minecraft:${name}`)
          }),
        ),
      ),
    )
  }
  return structChecksum(fields)
}

function fireworkExplosionChecksum(value: unknown): number | undefined {
  const explosion = value as {
    shape?: string
    colors?: number[]
    fadeColors?: number[]
    hasTrail?: boolean
    hasTwinkle?: boolean
  } | null
  if (!explosion?.shape) return undefined
  const fields: (readonly [number, number])[] = [field("shape", stringChecksum(explosion.shape))]
  if (explosion.colors?.length) {
    fields.push(field("colors", listChecksum(explosion.colors.map(intChecksum))))
  }
  if (explosion.fadeColors?.length) {
    fields.push(field("fade_colors", listChecksum(explosion.fadeColors.map(intChecksum))))
  }
  if (explosion.hasTrail) fields.push(field("has_trail", booleanChecksum(true)))
  if (explosion.hasTwinkle) fields.push(field("has_twinkle", booleanChecksum(true)))
  return structChecksum(fields)
}

function fireworksChecksum(value: unknown): number | undefined {
  const fireworks = value as { flightDuration?: number; explosions?: unknown[] } | null
  if (!fireworks) return undefined
  const fields: (readonly [number, number])[] = []
  if (fireworks.flightDuration) {
    fields.push(field("flight_duration", intChecksum(fireworks.flightDuration)))
  }
  const explosions = fireworks.explosions ?? []
  if (explosions.length) {
    const checksums: number[] = []
    for (const explosion of explosions) {
      const checksum = fireworkExplosionChecksum(explosion)
      if (checksum === undefined) return undefined
      checksums.push(checksum)
    }
    fields.push(field("explosions", listChecksum(checksums)))
  }
  return structChecksum(fields)
}

function bannerPatternsChecksum(value: unknown): number | undefined {
  if (!Array.isArray(value)) return undefined
  const layers = value as { pattern?: number; color?: number }[]
  const checksums = layers.map((layer) =>
    structChecksum([field("pattern", intChecksum(layer.pattern ?? 0)), field("color", intChecksum(layer.color ?? 0))]),
  )
  return listChecksum(checksums)
}

export function componentChecksum(kind: number, value: unknown): number | undefined {
  const name = ComponentTypes.byId[kind]?.name
  if (!name) return undefined

  if (INT_COMPONENTS.has(name)) return intChecksum(value as number)
  if (FLOAT_COMPONENTS.has(name)) return floatChecksum(value as number)
  if (UNIT_COMPONENTS.has(name)) return emptyMapChecksum
  if (STRING_ENUMS.has(name)) return stringChecksum(value as string)

  switch (name) {
    case "enchantment_glint_override":
      return booleanChecksum(value as boolean)
    case "item_model":
      return identifierChecksum(value as string)
    case "tooltip_style":
      return structChecksum([field("resource_location", identifierChecksum(value as string))])
    case "custom_name":
    case "item_name":
      return textChecksum(value)
    case "lore": {
      if (!Array.isArray(value)) return undefined
      const checksums: number[] = []
      for (const line of value) {
        const checksum = textChecksum(line)
        if (checksum === undefined) return undefined
        checksums.push(checksum)
      }
      return listChecksum(checksums)
    }
    case "custom_model_data":
      return customModelDataChecksum(value)
    case "food":
      return foodChecksum(value)
    case "use_cooldown":
      return useCooldownChecksum(value)
    case "tooltip_display":
      return tooltipDisplayChecksum(value)
    case "firework_explosion":
      return fireworkExplosionChecksum(value)
    case "fireworks":
      return fireworksChecksum(value)
    case "banner_patterns":
      return bannerPatternsChecksum(value)
    case "villager_food":
      // vanilla VillagerFood is a record {nutrition: positive int}
      return structChecksum([field("nutrition", intChecksum(value as number))])
  }
  return undefined
}

function componentValueBytes(id: number, value: unknown): Uint8Array {
  const writer = new Writer()
  writeDataComponentPatch(writer, { added: new Map([[id, value]]), removed: new Set() })
  const reader = new Reader(writer.finish())
  reader.readVarInt()
  reader.readVarInt()
  reader.readVarInt()
  return reader.readRest()
}

export function hashedPatch(patch: DataComponentPatch): HashedPatch {
  const added: HashedComponent[] = []
  for (const [kind, value] of patch.added) {
    const checksum = componentChecksum(kind, value) ?? crc32c(componentValueBytes(kind, value))
    added.push({ kind, checksum })
  }
  return { added, removed: [...patch.removed] }
}

const EMPTY_PATCH: DataComponentPatch = { added: new Map(), removed: new Set() }

export function hashedStack(item: StackLike | ItemStack | null): HashedStack | null {
  if (item === null || item.count <= 0) return null
  const patch = item.patch ?? EMPTY_PATCH
  const hashed = hashedPatch(patch)
  return { kind: item.id, count: item.count, added: hashed.added, removed: hashed.removed }
}
