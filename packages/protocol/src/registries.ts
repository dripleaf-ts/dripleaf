import { getCompound, getNumber, getString, nbtToPlain, type NbtValue } from "@dripleaf/nbt"

export interface RegistryEntry {
  key: string
  value: NbtValue | null
}

export interface RegistryDataPacket {
  id: string
  entries: RegistryEntry[]
}

export interface RegistryTag {
  name: string
  elements: number[]
}

export interface RegistryTagsPacket {
  tags: { id: string; tags: RegistryTag[] }[]
}

export interface DimensionType {
  id: string
  index: number
  piglinSafe: boolean
  natural: boolean
  ambientLight: number
  infiniburn?: string
  respawnAnchorWorks: boolean
  hasSkylight: boolean
  bedWorks: boolean
  effects: string
  hasRaids: boolean
  minY: number
  height: number
  logicalHeight: number
  coordinateScale: number
  ultrawarm: boolean
  hasCeiling: boolean
  monsterSpawnBlockLightLimit?: number
  monsterSpawnLightLevel?: number | Record<string, unknown>
  cloudHeight?: number
  fixedTime?: number
  raw: NbtValue | null
}

export interface BiomeEffects {
  skyColor?: number
  waterColor?: number
  waterFogColor?: number
  fogColor?: number
  grassColor?: number
  foliageColor?: number
  dryFoliageColor?: number
  grassColorModifier?: string
  music?: unknown
  ambientSound?: unknown
  additionsSound?: unknown
  moodSound?: unknown
  particle?: unknown
}

export interface Biome {
  id: string
  name: string
  index: number
  temperature?: number
  downfall?: number
  hasPrecipitation?: boolean
  effects?: BiomeEffects
  raw: NbtValue | null
}

export interface ChatTypeDecoration {
  translationKey: string
  parameters: string[]
  style: NbtValue | null
}

export interface ChatType {
  id: string
  index: number
  chat: ChatTypeDecoration
  narration: ChatTypeDecoration
  raw: NbtValue | null
}

export interface Enchantment {
  id: string
  index: number
  description?: NbtValue
  weight?: number
  maxLevel?: number
  anvilCost?: number
  minCost?: NbtValue
  maxCost?: NbtValue
  supportedItems?: NbtValue
  primaryItems?: NbtValue
  exclusiveSet?: NbtValue
  slots: string[]
  effects?: unknown
  raw: NbtValue | null
}

export interface DamageType {
  id: string
  index: number
  messageId: string
  scaling?: string
  exhaustion?: number
  effects?: string
  deathMessageType?: string
  raw: NbtValue | null
}

export const REGISTRY = {
  dimensionType: "minecraft:dimension_type",
  biome: "minecraft:worldgen/biome",
  chatType: "minecraft:chat_type",
  enchantment: "minecraft:enchantment",
  damageType: "minecraft:damage_type",
  trimMaterial: "minecraft:trim_material",
  trimPattern: "minecraft:trim_pattern",
  wolfVariant: "minecraft:wolf_variant",
  catVariant: "minecraft:cat_variant",
  worldClock: "minecraft:world_clock",
} as const

function bool(value: NbtValue | null | undefined, key: string): boolean {
  return (getNumber(value, key) ?? 0) !== 0
}

function optionalBool(value: NbtValue | null | undefined, key: string): boolean | undefined {
  const number = getNumber(value, key)
  return number === undefined ? undefined : number !== 0
}

function strings(value: NbtValue | null | undefined, key: string): string[] {
  const list = getCompound(value, key)
  if (list?.type !== "list") return []
  return list.value.flatMap((item) => (item.type === "string" ? [item.value] : []))
}

function chatDecoration(value: NbtValue | null | undefined, key: string): ChatTypeDecoration {
  const decoration = getCompound(value, key)
  return {
    translationKey: getString(decoration, "translation_key") ?? "",
    parameters: strings(decoration, "parameters"),
    style: getCompound(decoration, "style") ?? null,
  }
}

function dimensionType(entry: RegistryEntry, index: number): DimensionType | undefined {
  const value = entry.value
  if (value === null) return undefined
  const height = getNumber(value, "height") ?? 384
  const lightLevel = getCompound(value, "monster_spawn_light_level")
  return {
    id: entry.key,
    index,
    piglinSafe: bool(value, "piglin_safe"),
    natural: bool(value, "natural"),
    ambientLight: getNumber(value, "ambient_light") ?? 0,
    infiniburn: getString(value, "infiniburn"),
    respawnAnchorWorks: bool(value, "respawn_anchor_works"),
    hasSkylight: bool(value, "has_skylight"),
    bedWorks: bool(value, "bed_works"),
    effects: getString(value, "effects") ?? "minecraft:overworld",
    hasRaids: bool(value, "has_raids"),
    minY: getNumber(value, "min_y") ?? 0,
    height,
    logicalHeight: getNumber(value, "logical_height") ?? height,
    coordinateScale: getNumber(value, "coordinate_scale") ?? 1,
    ultrawarm: bool(value, "ultrawarm"),
    hasCeiling: bool(value, "has_ceiling"),
    monsterSpawnBlockLightLimit: getNumber(value, "monster_spawn_block_light_limit"),
    monsterSpawnLightLevel:
      lightLevel?.type === "compound"
        ? (nbtToPlain(lightLevel) as Record<string, unknown>)
        : getNumber(value, "monster_spawn_light_level"),
    cloudHeight: getNumber(value, "cloud_height"),
    fixedTime: getNumber(value, "fixed_time"),
    raw: value,
  }
}

function biome(entry: RegistryEntry, index: number): Biome {
  const value = entry.value
  const effects = getCompound(value, "effects")
  const color = (key: string) => getNumber(effects, key)
  return {
    id: entry.key,
    name: entry.key.slice(entry.key.indexOf(":") + 1),
    index,
    temperature: getNumber(value, "temperature"),
    downfall: getNumber(value, "downfall"),
    hasPrecipitation: optionalBool(value, "has_precipitation"),
    effects: effects
      ? {
          skyColor: color("sky_color"),
          waterColor: color("water_color"),
          waterFogColor: color("water_fog_color"),
          fogColor: color("fog_color"),
          grassColor: color("grass_color"),
          foliageColor: color("foliage_color"),
          dryFoliageColor: color("dry_foliage_color"),
          grassColorModifier: getString(effects, "grass_color_modifier"),
          music: plainField(effects, "music"),
          ambientSound: plainField(effects, "ambient_sound"),
          additionsSound: plainField(effects, "additions_sound"),
          moodSound: plainField(effects, "mood_sound"),
          particle: plainField(effects, "particle"),
        }
      : undefined,
    raw: value,
  }
}

function plainField(value: NbtValue | null | undefined, key: string): unknown {
  const field = getCompound(value, key)
  return field ? nbtToPlain(field) : undefined
}

function chatType(entry: RegistryEntry, index: number): ChatType {
  return {
    id: entry.key,
    index,
    chat: chatDecoration(entry.value, "chat"),
    narration: chatDecoration(entry.value, "narration"),
    raw: entry.value,
  }
}

function enchantment(entry: RegistryEntry, index: number): Enchantment {
  const value = entry.value
  return {
    id: entry.key,
    index,
    description: getCompound(value, "description"),
    weight: getNumber(value, "weight"),
    maxLevel: getNumber(value, "max_level"),
    anvilCost: getNumber(value, "anvil_cost"),
    minCost: getCompound(value, "min_cost"),
    maxCost: getCompound(value, "max_cost"),
    supportedItems: getCompound(value, "supported_items"),
    primaryItems: getCompound(value, "primary_items"),
    exclusiveSet: getCompound(value, "exclusive_set"),
    slots: strings(value, "slots"),
    effects: plainField(value, "effects"),
    raw: value,
  }
}

function damageType(entry: RegistryEntry, index: number): DamageType {
  const value = entry.value
  return {
    id: entry.key,
    index,
    messageId: getString(value, "message_id") ?? "",
    scaling: getString(value, "scaling"),
    exhaustion: getNumber(value, "exhaustion"),
    effects: getString(value, "effects"),
    deathMessageType: getString(value, "death_message_type"),
    raw: value,
  }
}

export class RegistryData {
  private readonly raw = new Map<string, RegistryEntry[]>()
  readonly tags = new Map<string, Map<string, RegistryTag>>()
  private dimensionTypes = new Map<number, DimensionType>()
  private biomes = new Map<number, Biome>()
  private chatTypes = new Map<number, ChatType>()
  private enchantments = new Map<number, Enchantment>()
  private damageTypes = new Map<number, DamageType>()

  apply(packet: RegistryDataPacket): void {
    this.raw.set(packet.id, packet.entries.map(copyEntry))
    this.clearCache()
  }

  applyTags(packet: RegistryTagsPacket): void {
    this.tags.clear()
    for (const registry of packet.tags) {
      const groups = new Map<string, RegistryTag>()
      for (const tag of registry.tags) groups.set(tag.name, tag)
      this.tags.set(registry.id, groups)
    }
  }

  clear(): void {
    this.raw.clear()
    this.tags.clear()
    this.clearCache()
  }

  private clearCache(): void {
    this.dimensionTypes.clear()
    this.biomes.clear()
    this.chatTypes.clear()
    this.enchantments.clear()
    this.damageTypes.clear()
  }

  private entriesFor(registryId: string): RegistryEntry[] | undefined {
    return this.raw.get(registryId) ?? this.raw.get(registryId.includes(":") ? registryId : `minecraft:${registryId}`)
  }

  entries(registryId: string): readonly RegistryEntry[] | undefined {
    return this.entriesFor(registryId)?.map(copyEntry)
  }

  get(registryId: string, key: string): RegistryEntry | undefined {
    const entries = this.entriesFor(registryId)
    if (!entries) return undefined
    const entry =
      entries.find((entry) => entry.key === key) ?? entries.find((entry) => entry.key === `minecraft:${key}`)
    return entry ? copyEntry(entry) : undefined
  }

  byId(registryId: string, index: number): RegistryEntry | undefined {
    const entry = this.entriesFor(registryId)?.[index]
    return entry ? copyEntry(entry) : undefined
  }

  indexOf(registryId: string, key: string): number | undefined {
    const entries = this.entriesFor(registryId)
    if (!entries) return undefined
    const index = entries.findIndex((entry) => entry.key === key || entry.key === `minecraft:${key}`)
    return index < 0 ? undefined : index
  }

  dimensionType(id: number | string): DimensionType | undefined {
    if (typeof id === "string") {
      const entry = this.get(REGISTRY.dimensionType, id)
      return entry ? dimensionType(entry, this.indexOf(REGISTRY.dimensionType, entry.key) ?? -1) : undefined
    }
    const cached = this.dimensionTypes.get(id)
    if (cached) return structuredClone(cached)
    const entry = this.byId(REGISTRY.dimensionType, id)
    if (!entry) return undefined
    const parsed = dimensionType(entry, id)
    if (parsed) this.dimensionTypes.set(id, parsed)
    return structuredClone(parsed)
  }

  biome(id: number | string): Biome | undefined {
    if (typeof id === "string") {
      const entry = this.get(REGISTRY.biome, id)
      return entry ? biome(entry, this.indexOf(REGISTRY.biome, entry.key) ?? -1) : undefined
    }
    const cached = this.biomes.get(id)
    if (cached) return structuredClone(cached)
    const entry = this.byId(REGISTRY.biome, id)
    if (!entry) return undefined
    const parsed = biome(entry, id)
    this.biomes.set(id, parsed)
    return structuredClone(parsed)
  }

  chatType(holderId: number): ChatType | undefined {
    return holderId > 0 ? this.chatTypeAt(holderId - 1) : undefined
  }

  chatTypeAt(index: number): ChatType | undefined {
    const cached = this.chatTypes.get(index)
    if (cached) return structuredClone(cached)
    const entry = this.byId(REGISTRY.chatType, index)
    if (!entry) return undefined
    const parsed = chatType(entry, index)
    this.chatTypes.set(index, parsed)
    return structuredClone(parsed)
  }

  enchantment(id: number | string): Enchantment | undefined {
    if (typeof id === "string") {
      const entry = this.get(REGISTRY.enchantment, id)
      return entry ? enchantment(entry, this.indexOf(REGISTRY.enchantment, entry.key) ?? -1) : undefined
    }
    const cached = this.enchantments.get(id)
    if (cached) return structuredClone(cached)
    const entry = this.byId(REGISTRY.enchantment, id)
    if (!entry) return undefined
    const parsed = enchantment(entry, id)
    this.enchantments.set(id, parsed)
    return structuredClone(parsed)
  }

  damageType(id: number | string): DamageType | undefined {
    if (typeof id === "string") {
      const entry = this.get(REGISTRY.damageType, id)
      return entry ? damageType(entry, this.indexOf(REGISTRY.damageType, entry.key) ?? -1) : undefined
    }
    const cached = this.damageTypes.get(id)
    if (cached) return structuredClone(cached)
    const entry = this.byId(REGISTRY.damageType, id)
    if (!entry) return undefined
    const parsed = damageType(entry, id)
    this.damageTypes.set(id, parsed)
    return structuredClone(parsed)
  }

  tag(registryId: string, tagName: string): RegistryTag | undefined {
    const name = tagName.includes(":") ? tagName : `minecraft:${tagName}`
    return this.tags.get(registryId)?.get(name) ?? this.tags.get(`minecraft:${registryId}`)?.get(name)
  }

  hasTag(registryId: string, tagName: string, element: number): boolean {
    return this.tag(registryId, tagName)?.elements.includes(element) ?? false
  }

  tagEntries(registryId: string, tagName: string): RegistryEntry[] {
    const tag = this.tag(registryId, tagName)
    if (!tag) return []
    return tag.elements.flatMap((id) => {
      const entry = this.byId(registryId, id)
      return entry ? [entry] : []
    })
  }
}

function copyEntry(entry: RegistryEntry): RegistryEntry {
  return { key: entry.key, value: entry.value ? copyNbt(entry.value) : null }
}

function copyNbt(value: NbtValue): NbtValue {
  switch (value.type) {
    case "compound":
      return {
        type: "compound",
        value: Object.fromEntries(Object.entries(value.value).map(([key, child]) => [key, copyNbt(child)])),
      }
    case "list":
      return { ...value, value: value.value.map(copyNbt) }
    case "byteArray":
      return { type: "byteArray", value: Uint8Array.from(value.value) }
    case "intArray":
      return { type: "intArray", value: [...value.value] }
    case "longArray":
      return { ...value, value: [...value.value] }
    default:
      return { ...value }
  }
}
