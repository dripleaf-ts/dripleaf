import { ProtocolError, Reader, Writer, type Vec3 } from "@dripleaf/codec"
import { readAnonymousNbt, readOptionalNbt, writeAnonymousNbt, writeOptionalNbt, type NbtValue } from "@dripleaf/nbt"
import { ComponentTypes } from "@dripleaf/registry"

export class UnsupportedComponentError extends ProtocolError {
  readonly componentId: number

  constructor(componentId: number) {
    const name = ComponentTypes.byId[componentId]?.name
    super(name ? `unsupported data component ${name} (id ${componentId})` : `unknown data component id ${componentId}`)
    this.name = "UnsupportedComponentError"
    this.componentId = componentId
  }
}

export type DataComponentExactPredicate = DataComponentPatch

export class DataComponentPatch {
  constructor(
    public added: Map<number, unknown> = new Map(),

    public removed: Set<number> = new Set(),
  ) {}
}

export class ItemStack {
  constructor(
    public id: number,
    public count: number,
    public patch: DataComponentPatch = new DataComponentPatch(),
  ) {}
}

export class ItemStackTemplate {
  constructor(
    public id: number,
    public count: number,
    public patch: DataComponentPatch = new DataComponentPatch(),
  ) {}
}

export type Holder<T> = { reference: number } | { direct: T }

export type HolderSet = { ids: number[] } | { named: string }

export interface Filterable<T> {
  raw: T
  filtered: T | null
}

export interface MobEffectInstance {
  id: number
  amplifier: number
  duration: number
  ambient: boolean
  showParticles: boolean
  showIcon: boolean
  hiddenEffect: MobEffectInstance | null
}

export type ConsumeEffect =
  | { type: "apply_effects"; effects: MobEffectInstance[]; probability: number }
  | { type: "remove_effects"; effects: HolderSet }
  | { type: "clear_all_effects" }
  | { type: "teleport_randomly"; diameter: number }
  | { type: "play_sound"; sound: Holder<CustomSound> }

export interface AttributeModifierEntry {
  attribute: number
  id: string
  amount: number
  operation: AttributeModifierOperation
  slot: EquipmentSlotGroup
  display: AttributeModifierDisplay
}

export type AttributeModifierDisplay =
  | { type: "default" }
  | { type: "hidden" }
  | { type: "override"; text: NbtValue | null }

export interface ToolRule {
  blocks: HolderSet
  speed: number | null
  correctForDrops: boolean | null
}

export interface ToolComponent {
  rules: ToolRule[]
  defaultMiningSpeed: number
  damagePerBlock: number
  canDestroyBlocksInCreative: boolean
}

export interface EquippableComponent {
  slot: EquipmentSlot
  equipSound: Holder<CustomSound>
  assetId: string | null
  cameraOverlay: string | null
  allowedEntities: HolderSet | null
  dispensable: boolean
  swappable: boolean
  damageOnHurt: boolean
  equipOnInteract: boolean
  canBeSheared: boolean
  shearingSound: Holder<CustomSound>
}

export interface CustomModelDataComponent {
  floats: number[]
  flags: boolean[]
  strings: string[]
  colors: number[]
}

export interface FoodComponent {
  nutrition: number
  saturation: number
  canAlwaysEat: boolean
}

export interface ConsumableComponent {
  consumeSeconds: number
  animation: ItemUseAnimation
  sound: Holder<CustomSound>
  hasConsumeParticles: boolean
  onConsumeEffects: ConsumeEffect[]
}

export interface CustomSound {
  soundId: string
  range: number | null
}

export interface PotionContentsComponent {
  potion: number | null
  customColor: number | null
  customEffects: MobEffectInstance[]
  customName: string | null
}

export interface WritableBookContentComponent {
  pages: Filterable<string>[]
}

export interface WrittenBookContentComponent {
  title: Filterable<string>
  author: string
  generation: number
  pages: Filterable<NbtValue | null>[]
  resolved: boolean
}

export interface EntityDataComponent {
  id: number
  data: NbtValue
}

export interface InstrumentData {
  soundEvent: Holder<CustomSound>
  useDuration: number
  range: number
  description: NbtValue | null
}

export interface JukeboxSongData {
  soundEvent: Holder<CustomSound>
  description: NbtValue | null
  lengthInSeconds: number
  comparatorOutput: number
}

export interface LodestoneTrackerComponent {
  target: { dimension: string; pos: Vec3 } | null
  tracked: boolean
}

export type FireworkExplosionShape = "small_ball" | "large_ball" | "star" | "creeper" | "burst"

export interface FireworkExplosionComponent {
  shape: FireworkExplosionShape
  colors: number[]
  fadeColors: number[]
  hasTrail: boolean
  hasTwinkle: boolean
}

export interface FireworksComponent {
  flightDuration: number
  explosions: FireworkExplosionComponent[]
}

export interface GameProfileProperty {
  value: string
  signature: string | null
}

export interface ProfileComponent {
  profile:
    | {
        type: "partial"
        name: string | null
        id: string | null
        properties: Record<string, GameProfileProperty>
      }
    | {
        type: "full"
        uuid: string
        name: string
        properties: Record<string, GameProfileProperty>
      }
  skin: {
    texture: string | null
    cape: string | null
    elytra: string | null
    model: PlayerModelType | null
  }
}

export interface BannerPatternLayer {
  pattern: number
  color: number
}

export interface BeehiveOccupant {
  entityData: EntityDataComponent
  ticksInHive: number
  minTicksInHive: number
}

export type ResolvableInt = { reference: string } | { constant: number }
export type ResolvableFloat = { reference: string } | { constant: number }

export interface SignTextComponent {
  messages: (NbtValue | null)[]
  filteredMessages: (NbtValue | null)[] | null
  color: DyeColor | null
  hasGlowingText: boolean
}

const RARITIES = ["common", "uncommon", "rare", "epic"] as const
const DYE_COLORS = [
  "white",
  "orange",
  "magenta",
  "light_blue",
  "yellow",
  "lime",
  "pink",
  "gray",
  "light_gray",
  "cyan",
  "purple",
  "blue",
  "brown",
  "green",
  "red",
  "black",
] as const
const EQUIPMENT_SLOT_GROUPS = [
  "any",
  "mainhand",
  "offhand",
  "hand",
  "feet",
  "legs",
  "chest",
  "head",
  "armor",
  "body",
] as const
const ATTRIBUTE_MODIFIER_OPERATIONS = ["add_value", "add_multiplied_base", "add_multiplied_total"] as const
const ITEM_USE_ANIMATIONS = [
  "none",
  "eat",
  "drink",
  "block",
  "bow",
  "spear",
  "crossbow",
  "spyglass",
  "toot_horn",
  "brush",
] as const
const MAP_POST_PROCESSING = ["lock", "scale"] as const
const PLAYER_MODEL_TYPES = ["wide", "slim"] as const
const SWING_ANIMATION_KINDS = ["none", "whack", "stab"] as const
const FIREWORK_EXPLOSION_SHAPES = ["small_ball", "large_ball", "star", "creeper", "burst"] as const
const SALMON_SIZES = ["small", "medium", "large"] as const
const FOX_VARIANTS = ["red", "snow"] as const
const PARROT_VARIANTS = ["red_blue", "blue", "green", "yellow_blue", "gray"] as const
const TROPICAL_FISH_PATTERNS = [
  "kob",
  "sunstreak",
  "snooper",
  "dasher",
  "brinely",
  "spotty",
  "flopper",
  "stripey",
  "glitter",
  "blockfish",
  "betty",
  "clayfish",
] as const
const MOOSHROOM_VARIANTS = ["red", "brown"] as const
const RABBIT_VARIANTS = ["brown", "white", "black", "white_splotched", "gold", "salt", "evil"] as const
const HORSE_VARIANTS = ["white", "creamy", "chestnut", "brown", "black", "gray", "dark_brown"] as const
const LLAMA_VARIANTS = ["creamy", "white", "brown", "gray"] as const
const AXOLOTL_VARIANTS = ["lucy", "wild", "gold", "cyan", "blue"] as const

export type Rarity = (typeof RARITIES)[number]
export type DyeColor = (typeof DYE_COLORS)[number]
export const EquipmentSlot = {
  Mainhand: "mainhand",
  Offhand: "offhand",
  Feet: "feet",
  Legs: "legs",
  Chest: "chest",
  Head: "head",
  Body: "body",
  Saddle: "saddle",
} as const
export type EquipmentSlot = (typeof EquipmentSlot)[keyof typeof EquipmentSlot]
const EQUIPMENT_SLOTS = Object.values(EquipmentSlot)
export type EquipmentSlotGroup = (typeof EQUIPMENT_SLOT_GROUPS)[number]
export type AttributeModifierOperation = (typeof ATTRIBUTE_MODIFIER_OPERATIONS)[number]
export type ItemUseAnimation = (typeof ITEM_USE_ANIMATIONS)[number]
export type PlayerModelType = (typeof PLAYER_MODEL_TYPES)[number]

interface ComponentCodec {
  read(reader: Reader): unknown
  write(writer: Writer, value: unknown): void
}

function codec<T>(read: (reader: Reader) => T, write: (writer: Writer, value: T) => void): ComponentCodec {
  return { read, write: (writer, value) => write(writer, value as T) }
}

function readList<T>(reader: Reader, read: (reader: Reader) => T): T[] {
  const length = reader.readVarInt()
  if (length < 0 || length > reader.remaining) throw new ProtocolError(`invalid list length ${length}`)
  const values: T[] = []
  for (let i = 0; i < length; i++) values.push(read(reader))
  return values
}

function writeList<T>(writer: Writer, values: readonly T[], write: (writer: Writer, value: T) => void): void {
  writer.writeVarInt(values.length)
  for (const value of values) write(writer, value)
}

function readOptional<T>(reader: Reader, read: (reader: Reader) => T): T | null {
  return reader.readBool() ? read(reader) : null
}

function writeOptional<T>(writer: Writer, value: T | null, write: (writer: Writer, value: T) => void): void {
  if (value === null) writer.writeBool(false)
  else {
    writer.writeBool(true)
    write(writer, value)
  }
}

function readEnum<T extends string>(reader: Reader, values: readonly T[], what: string): T {
  const id = reader.readVarInt()
  const value = values[id]
  if (value === undefined) throw new ProtocolError(`invalid ${what} id ${id}`)
  return value
}

function writeEnum<T extends string>(writer: Writer, values: readonly T[], value: string, what: string): void {
  const id = values.indexOf(value as T)
  if (id === -1) throw new ProtocolError(`invalid ${what} value ${JSON.stringify(value)}`)
  writer.writeVarInt(id)
}

function readMap<K, V>(reader: Reader, readKey: (reader: Reader) => K, readValue: (reader: Reader) => V): Map<K, V> {
  const length = reader.readVarInt()
  if (length < 0 || length > reader.remaining) throw new ProtocolError(`invalid map length ${length}`)
  const values = new Map<K, V>()
  for (let i = 0; i < length; i++) values.set(readKey(reader), readValue(reader))
  return values
}

function writeMap<K, V>(
  writer: Writer,
  values: ReadonlyMap<K, V>,
  writeKey: (writer: Writer, key: K) => void,
  writeValue: (writer: Writer, value: V) => void,
): void {
  writer.writeVarInt(values.size)
  for (const [key, value] of values) {
    writeKey(writer, key)
    writeValue(writer, value)
  }
}

function readHolder<T>(reader: Reader, readDirect: (reader: Reader) => T): Holder<T> {
  const id = reader.readVarInt()
  return id === 0 ? { direct: readDirect(reader) } : { reference: id - 1 }
}

function writeHolder<T>(writer: Writer, holder: Holder<T>, writeDirect: (writer: Writer, value: T) => void): void {
  if ("reference" in holder) writer.writeVarInt(holder.reference + 1)
  else {
    writer.writeVarInt(0)
    writeDirect(writer, holder.direct)
  }
}

function readHolderSet(reader: Reader): HolderSet {
  const size = reader.readVarInt()
  if (size === 0) return { named: reader.readString() }
  if (size < 0 || size - 1 > reader.remaining) throw new ProtocolError(`invalid holder set size ${size}`)
  const ids: number[] = []
  for (let i = 0; i < size - 1; i++) ids.push(reader.readVarInt())
  return { ids }
}

function writeHolderSet(writer: Writer, value: HolderSet): void {
  if ("named" in value) {
    writer.writeVarInt(0).writeString(value.named)
    return
  }
  writer.writeVarInt(value.ids.length + 1)
  for (const id of value.ids) writer.writeVarInt(id)
}

function readFilterable<T>(reader: Reader, read: (reader: Reader) => T): Filterable<T> {
  return { raw: read(reader), filtered: readOptional(reader, read) }
}

function writeFilterable<T>(writer: Writer, value: Filterable<T>, write: (writer: Writer, value: T) => void): void {
  write(writer, value.raw)
  writeOptional(writer, value.filtered, write)
}

function readCustomSound(reader: Reader): CustomSound {
  return { soundId: reader.readString(), range: readOptional(reader, (r) => r.readF32()) }
}

function writeCustomSound(writer: Writer, value: CustomSound): void {
  writer.writeString(value.soundId)
  writeOptional(writer, value.range, (w, range) => w.writeF32(range))
}

function readText(reader: Reader): NbtValue | null {
  return readOptionalNbt(reader)
}

function writeText(writer: Writer, value: NbtValue | null): void {
  writeOptionalNbt(writer, value)
}

function readMobEffectInstance(reader: Reader): MobEffectInstance {
  return readMobEffectDetails(reader, reader.readVarInt())
}

// bounded recursion for self-nesting readers (hidden effects, bundled
// stacks): a hostile server must not be able to overflow the stack
let componentReadDepth = 0
const MAX_COMPONENT_DEPTH = 512

function enterComponentRead(): void {
  if (++componentReadDepth > MAX_COMPONENT_DEPTH) {
    componentReadDepth--
    throw new ProtocolError(`data component nesting deeper than ${MAX_COMPONENT_DEPTH}`)
  }
}

function exitComponentRead(): void {
  componentReadDepth--
}

function readMobEffectDetails(reader: Reader, id: number): MobEffectInstance {
  enterComponentRead()
  try {
    return {
      id,
      amplifier: reader.readVarInt(),
      duration: reader.readVarIntSigned(),
      ambient: reader.readBool(),
      showParticles: reader.readBool(),
      showIcon: reader.readBool(),
      hiddenEffect: readOptional(reader, (r) => readMobEffectDetails(r, id)),
    }
  } finally {
    exitComponentRead()
  }
}

function writeMobEffectInstance(writer: Writer, value: MobEffectInstance): void {
  writer.writeVarInt(value.id)
  writeMobEffectDetails(writer, value)
}

function writeMobEffectDetails(writer: Writer, value: MobEffectInstance): void {
  writer.writeVarInt(value.amplifier).writeVarInt(value.duration)
  writer.writeBool(value.ambient).writeBool(value.showParticles).writeBool(value.showIcon)
  writeOptional(writer, value.hiddenEffect, writeMobEffectDetails)
}

function readConsumeEffect(reader: Reader): ConsumeEffect {
  switch (reader.readVarInt()) {
    case 0:
      return {
        type: "apply_effects",
        effects: readList(reader, readMobEffectInstance),
        probability: reader.readF32(),
      }
    case 1:
      return { type: "remove_effects", effects: readHolderSet(reader) }
    case 2:
      return { type: "clear_all_effects" }
    case 3:
      return { type: "teleport_randomly", diameter: reader.readF32() }
    case 4:
      return { type: "play_sound", sound: readHolder(reader, readCustomSound) }
    default:
      throw new ProtocolError("invalid consume effect id")
  }
}

function writeConsumeEffect(writer: Writer, value: ConsumeEffect): void {
  switch (value.type) {
    case "apply_effects":
      writer.writeVarInt(0)
      writeList(writer, value.effects, writeMobEffectInstance)
      writer.writeF32(value.probability)
      break
    case "remove_effects":
      writer.writeVarInt(1)
      writeHolderSet(writer, value.effects)
      break
    case "clear_all_effects":
      writer.writeVarInt(2)
      break
    case "teleport_randomly":
      writer.writeVarInt(3).writeF32(value.diameter)
      break
    case "play_sound":
      writer.writeVarInt(4)
      writeHolder(writer, value.sound, writeCustomSound)
      break
  }
}

export function readItemStack(reader: Reader): ItemStack | null {
  enterComponentRead()
  try {
    const count = reader.readVarInt()
    if (count === 0) return null
    const id = reader.readVarInt()
    return new ItemStack(id, count, readDataComponentPatch(reader))
  } finally {
    exitComponentRead()
  }
}

export function writeItemStack(writer: Writer, item: ItemStack | null): void {
  if (item === null || item.count <= 0) {
    writer.writeVarInt(0)
    return
  }
  writer.writeVarInt(item.count).writeVarInt(item.id)
  writeDataComponentPatch(writer, item.patch)
}

function readItemStackTemplate(reader: Reader): ItemStackTemplate {
  enterComponentRead()
  try {
    // vanilla ItemStackTemplate wire order is (item, count, patch) —
    // the reverse of ItemStack's (count, item, patch)
    return new ItemStackTemplate(reader.readVarInt(), reader.readVarInt(), readDataComponentPatch(reader))
  } finally {
    exitComponentRead()
  }
}

function writeItemStackTemplate(writer: Writer, value: ItemStackTemplate): void {
  writer.writeVarInt(value.id).writeVarInt(value.count)
  writeDataComponentPatch(writer, value.patch)
}

export function readDataComponents(reader: Reader): Map<number, unknown> {
  const length = reader.readVarInt()
  if (length < 0 || length > reader.remaining) throw new ProtocolError(`invalid component count ${length}`)
  const components = new Map<number, unknown>()
  for (let i = 0; i < length; i++) {
    const id = reader.readVarInt()
    const definition = COMPONENT_CODECS[id]
    if (!definition) throw new UnsupportedComponentError(id)
    components.set(id, definition.read(reader))
  }
  return components
}

export function writeDataComponents(writer: Writer, components: ReadonlyMap<number, unknown>): void {
  writer.writeVarInt(components.size)
  for (const [id, value] of components) {
    writer.writeVarInt(id)
    const definition = COMPONENT_CODECS[id]
    if (!definition) throw new UnsupportedComponentError(id)
    definition.write(writer, value)
  }
}

function readAttributeModifierDisplay(reader: Reader): AttributeModifierDisplay {
  switch (reader.readVarInt()) {
    case 0:
      return { type: "default" }
    case 1:
      return { type: "hidden" }
    case 2:
      return { type: "override", text: readText(reader) }
    default:
      throw new ProtocolError("invalid attribute modifier display")
  }
}

function writeAttributeModifierDisplay(writer: Writer, value: AttributeModifierDisplay): void {
  switch (value.type) {
    case "default":
      writer.writeVarInt(0)
      break
    case "hidden":
      writer.writeVarInt(1)
      break
    case "override":
      writer.writeVarInt(2)
      writeText(writer, value.text)
      break
  }
}

function readBlockStateValueMatcher(reader: Reader): unknown {
  const kind = reader.readVarInt()
  if (kind === 0) return { type: "exact", value: reader.readString() }
  if (kind === 1) {
    return {
      type: "range",
      min: readOptional(reader, (r) => r.readString()),
      max: readOptional(reader, (r) => r.readString()),
    }
  }
  throw new ProtocolError(`invalid block state value matcher id ${kind}`)
}

function writeBlockStateValueMatcher(writer: Writer, value: unknown): void {
  const matcher = value as { type: "exact"; value: string } | { type: "range"; min: string | null; max: string | null }
  if (matcher.type === "exact") {
    writer.writeVarInt(0).writeString(matcher.value)
  } else {
    writer.writeVarInt(1)
    writeOptional(writer, matcher.min, (w, min) => w.writeString(min))
    writeOptional(writer, matcher.max, (w, max) => w.writeString(max))
  }
}

function readDataComponentMatchers(reader: Reader): unknown {
  return {
    exact: readList(reader, readDataComponents),
    partial: readList(reader, (r) => ({
      kind: r.readVarInt(),
      value: readAnonymousNbt(r),
    })),
  }
}

function writeDataComponentMatchers(writer: Writer, value: unknown): void {
  const matchers = value as {
    exact: Map<number, unknown>[]
    partial: { kind: number; value: NbtValue }[]
  }
  writeList(writer, matchers.exact, writeDataComponents)
  writeList(writer, matchers.partial, (w, predicate) => {
    w.writeVarInt(predicate.kind)
    writeAnonymousNbt(w, predicate.value)
  })
}

function readBlockPredicate(reader: Reader): unknown {
  return {
    blocks: readOptional(reader, readHolderSet),
    properties: readOptional(reader, (r) =>
      readList(r, (p) => ({ name: p.readString(), valueMatcher: readBlockStateValueMatcher(p) })),
    ),
    nbt: readOptional(reader, readAnonymousNbt),
    components: readDataComponentMatchers(reader),
  }
}

function writeBlockPredicate(writer: Writer, value: unknown): void {
  const predicate = value as {
    blocks: HolderSet | null
    properties: { name: string; valueMatcher: unknown }[] | null
    nbt: NbtValue | null
    components: unknown
  }
  writeOptional(writer, predicate.blocks, writeHolderSet)
  writeOptional(writer, predicate.properties, (w, properties) =>
    writeList(w, properties, (pw, property) => {
      pw.writeString(property.name)
      writeBlockStateValueMatcher(pw, property.valueMatcher)
    }),
  )
  writeOptional(writer, predicate.nbt, writeAnonymousNbt)
  writeDataComponentMatchers(writer, predicate.components)
}

function readResourceTexture(reader: Reader): string {
  return reader.readString()
}

function writeResourceTexture(writer: Writer, value: string): void {
  writer.writeString(value)
}

function readProfileProperties(reader: Reader): Record<string, GameProfileProperty> {
  const length = reader.readVarInt()
  if (length > reader.remaining) throw new ProtocolError(`invalid profile properties length ${length}`)
  const properties: Record<string, GameProfileProperty> = {}
  for (let i = 0; i < length; i++) {
    const key = reader.readString(16)
    properties[key] = {
      value: reader.readString(),
      signature: readOptional(reader, (r) => r.readString()),
    }
  }
  return properties
}

function writeProfileProperties(writer: Writer, properties: Record<string, GameProfileProperty>): void {
  const entries = Object.entries(properties)
  writer.writeVarInt(entries.length)
  for (const [key, property] of entries) {
    writer.writeString(key).writeString(property.value)
    writeOptional(writer, property.signature, (w, signature) => w.writeString(signature))
  }
}

function readResolvableInt(reader: Reader): ResolvableInt {
  const kind = reader.readVarInt()
  if (kind === 0) return { reference: reader.readString() }
  if (kind === 1) return { constant: reader.readI32() }
  throw new ProtocolError(`invalid resolvable int kind ${kind}`)
}

function writeResolvableInt(writer: Writer, value: ResolvableInt): void {
  if ("reference" in value) writer.writeVarInt(0).writeString(value.reference)
  else writer.writeVarInt(1).writeI32(value.constant)
}

function readResolvableFloat(reader: Reader): ResolvableFloat {
  const kind = reader.readVarInt()
  if (kind === 0) return { reference: reader.readString() }
  if (kind === 1) return { constant: reader.readF32() }
  throw new ProtocolError(`invalid resolvable float kind ${kind}`)
}

function writeResolvableFloat(writer: Writer, value: ResolvableFloat): void {
  if ("reference" in value) writer.writeVarInt(0).writeString(value.reference)
  else writer.writeVarInt(1).writeF32(value.constant)
}

function readSwingAnimation(reader: Reader): { kind: string; duration: number } {
  return {
    kind: readEnum(reader, SWING_ANIMATION_KINDS, "swing animation"),
    duration: reader.readVarInt(),
  }
}

function writeSwingAnimation(writer: Writer, value: unknown): void {
  const animation = value as { kind: string; duration: number }
  writeEnum(writer, SWING_ANIMATION_KINDS, animation.kind, "swing animation")
  writer.writeVarInt(animation.duration)
}

function readSignText(reader: Reader): SignTextComponent {
  return {
    messages: [readText(reader), readText(reader), readText(reader), readText(reader)],
    filteredMessages: readOptional(reader, (r) => [readText(r), readText(r), readText(r), readText(r)]),
    color: readOptional(reader, (r) => readEnum(r, DYE_COLORS, "dye color")),
    hasGlowingText: reader.readBool(),
  }
}

function writeSignText(writer: Writer, value: SignTextComponent): void {
  // the wire format is exactly 4 lines; pad short arrays, refuse long ones
  // rather than silently desyncing the stream
  if (value.messages.length > 4) throw new ProtocolError("sign text has more than 4 messages")
  for (let i = 0; i < 4; i++) writeText(writer, value.messages[i] ?? null)
  writeOptional(writer, value.filteredMessages, (w, messages) => {
    if (messages.length > 4) throw new ProtocolError("sign filtered text has more than 4 messages")
    for (let i = 0; i < 4; i++) writeText(w, messages[i] ?? null)
  })
  writeOptional(writer, value.color, (w, color) => writeEnum(w, DYE_COLORS, color, "dye color"))
  writer.writeBool(value.hasGlowingText)
}

function readInstrumentData(reader: Reader): InstrumentData {
  return {
    soundEvent: readHolder(reader, readCustomSound),
    useDuration: reader.readF32(),
    range: reader.readF32(),
    description: readText(reader),
  }
}

function writeInstrumentData(writer: Writer, value: InstrumentData): void {
  writeHolder(writer, value.soundEvent, writeCustomSound)
  writer.writeF32(value.useDuration).writeF32(value.range)
  writeText(writer, value.description)
}

function readJukeboxSongData(reader: Reader): JukeboxSongData {
  return {
    soundEvent: readHolder(reader, readCustomSound),
    description: readText(reader),
    lengthInSeconds: reader.readF32(),
    comparatorOutput: reader.readVarInt(),
  }
}

function writeJukeboxSongData(writer: Writer, value: JukeboxSongData): void {
  writeHolder(writer, value.soundEvent, writeCustomSound)
  writeText(writer, value.description)
  writer.writeF32(value.lengthInSeconds).writeVarInt(value.comparatorOutput)
}

function readPaintingVariantData(reader: Reader): unknown {
  return {
    width: reader.readVarInt(),
    height: reader.readVarInt(),
    assetId: reader.readString(),
    title: readText(reader),
    author: readText(reader),
  }
}

function writePaintingVariantData(writer: Writer, value: unknown): void {
  const data = value as {
    width: number
    height: number
    assetId: string
    title: NbtValue | null
    author: NbtValue | null
  }
  writer.writeVarInt(data.width).writeVarInt(data.height).writeString(data.assetId)
  writeText(writer, data.title)
  writeText(writer, data.author)
}

function readTrimMaterialData(reader: Reader): unknown {
  const suffix = reader.readString()
  const overrides = readList(reader, (r) => ({ id: r.readString(), suffix: r.readString() }))
  return { suffix, overrides, description: readText(reader) }
}

function writeTrimMaterialData(writer: Writer, value: unknown): void {
  const data = value as {
    suffix: string
    overrides: { id: string; suffix: string }[]
    description: NbtValue | null
  }
  writer.writeString(data.suffix)
  writeList(writer, data.overrides, (w, override) => {
    w.writeString(override.id).writeString(override.suffix)
  })
  writeText(writer, data.description)
}

function readFireworkExplosion(reader: Reader): FireworkExplosionComponent {
  return {
    shape: readEnum(reader, FIREWORK_EXPLOSION_SHAPES, "firework shape"),
    colors: readList(reader, (r) => r.readI32()),
    fadeColors: readList(reader, (r) => r.readI32()),
    hasTrail: reader.readBool(),
    hasTwinkle: reader.readBool(),
  }
}

function writeFireworkExplosion(writer: Writer, value: FireworkExplosionComponent): void {
  writeEnum(writer, FIREWORK_EXPLOSION_SHAPES, value.shape, "firework shape")
  writeList(writer, value.colors, (w, color) => w.writeI32(color))
  writeList(writer, value.fadeColors, (w, color) => w.writeI32(color))
  writer.writeBool(value.hasTrail).writeBool(value.hasTwinkle)
}

const COMPONENT_CODECS_BY_NAME: Record<string, ComponentCodec> = {
  custom_data: codec(readAnonymousNbt, writeAnonymousNbt),
  max_stack_size: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  max_damage: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  damage: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  unbreakable: codec(
    () => true,
    () => {},
  ),
  use_effects: codec(
    (r) => ({
      canSprint: r.readBool(),
      interactVibrations: r.readBool(),
      speedMultiplier: r.readF32(),
    }),
    (w, value) => {
      w.writeBool(value.canSprint).writeBool(value.interactVibrations).writeF32(value.speedMultiplier)
    },
  ),
  custom_name: codec(readText, writeText),
  minimum_attack_charge: codec(
    (r) => r.readF32(),
    (w, value) => w.writeF32(value),
  ),
  damage_type: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  item_name: codec(readText, writeText),
  item_model: codec(
    (r) => r.readString(),
    (w, value) => w.writeString(value),
  ),
  lore: codec(
    (r) => readList(r, readText),
    (w, value) => writeList(w, value, writeText),
  ),
  rarity: codec(
    (r) => readEnum(r, RARITIES, "rarity"),
    (w, value) => writeEnum(w, RARITIES, value, "rarity"),
  ),
  enchantments: codec(
    (r) =>
      readMap(
        r,
        (x) => x.readVarInt(),
        (x) => x.readVarInt(),
      ),
    (w, value) =>
      writeMap(
        w,
        value,
        (x, key) => x.writeVarInt(key),
        (x, level) => x.writeVarInt(level),
      ),
  ),
  can_place_on: codec(
    (r) => readList(r, readBlockPredicate),
    (w, value) => writeList(w, value, writeBlockPredicate),
  ),
  can_break: codec(
    (r) => readList(r, readBlockPredicate),
    (w, value) => writeList(w, value, writeBlockPredicate),
  ),
  attribute_modifiers: codec(
    (r) =>
      readList(r, (x) => ({
        attribute: x.readVarInt(),
        id: x.readString(),
        amount: x.readF64(),
        operation: readEnum(x, ATTRIBUTE_MODIFIER_OPERATIONS, "attribute operation"),
        slot: readEnum(x, EQUIPMENT_SLOT_GROUPS, "equipment slot group"),
        display: readAttributeModifierDisplay(x),
      })),
    (w, value) =>
      writeList(w, value, (x, modifier) => {
        x.writeVarInt(modifier.attribute).writeString(modifier.id).writeF64(modifier.amount)
        writeEnum(x, ATTRIBUTE_MODIFIER_OPERATIONS, modifier.operation, "attribute operation")
        writeEnum(x, EQUIPMENT_SLOT_GROUPS, modifier.slot, "equipment slot group")
        writeAttributeModifierDisplay(x, modifier.display)
      }),
  ),
  custom_model_data: codec(
    (r) => ({
      floats: readList(r, (x) => x.readF32()),
      flags: readList(r, (x) => x.readBool()),
      strings: readList(r, (x) => x.readString()),
      colors: readList(r, (x) => x.readI32()),
    }),
    (w, value) => {
      writeList(w, value.floats, (x, item) => x.writeF32(item))
      writeList(w, value.flags, (x, item) => x.writeBool(item))
      writeList(w, value.strings, (x, item) => x.writeString(item))
      writeList(w, value.colors, (x, item) => x.writeI32(item))
    },
  ),
  tooltip_display: codec(
    (r) => ({
      hideTooltip: r.readBool(),
      hiddenComponents: readList(r, (x) => x.readVarInt()),
    }),
    (w, value) => {
      w.writeBool(value.hideTooltip)
      writeList(w, value.hiddenComponents, (x, id) => x.writeVarInt(id))
    },
  ),
  repair_cost: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  creative_slot_lock: codec(
    () => true,
    () => {},
  ),
  enchantment_glint_override: codec(
    (r) => r.readBool(),
    (w, value) => w.writeBool(value),
  ),
  intangible_projectile: codec(
    () => true,
    () => {},
  ),
  food: codec(
    (r) => ({
      nutrition: r.readVarInt(),
      saturation: r.readF32(),
      canAlwaysEat: r.readBool(),
    }),
    (w, value) => {
      w.writeVarInt(value.nutrition).writeF32(value.saturation).writeBool(value.canAlwaysEat)
    },
  ),
  consumable: codec(
    (r) => ({
      consumeSeconds: r.readF32(),
      animation: readEnum(r, ITEM_USE_ANIMATIONS, "use animation"),
      sound: readHolder(r, readCustomSound),
      hasConsumeParticles: r.readBool(),
      onConsumeEffects: readList(r, readConsumeEffect),
    }),
    (w, value) => {
      w.writeF32(value.consumeSeconds)
      writeEnum(w, ITEM_USE_ANIMATIONS, value.animation, "use animation")
      writeHolder(w, value.sound, writeCustomSound)
      w.writeBool(value.hasConsumeParticles)
      writeList(w, value.onConsumeEffects, writeConsumeEffect)
    },
  ),
  use_remainder: codec(readItemStackTemplate, writeItemStackTemplate),
  use_cooldown: codec(
    (r) => ({
      seconds: r.readF32(),
      cooldownGroup: readOptional(r, (x) => x.readString()),
    }),
    (w, value) => {
      w.writeF32(value.seconds)
      writeOptional(w, value.cooldownGroup, (x, group) => x.writeString(group))
    },
  ),
  damage_resistant: codec(
    (r) => ({ types: readHolderSet(r) }),
    (w, value) => writeHolderSet(w, value.types),
  ),
  tool: codec(
    (r) => ({
      rules: readList(r, (x) => ({
        blocks: readHolderSet(x),
        speed: readOptional(x, (y) => y.readF32()),
        correctForDrops: readOptional(x, (y) => y.readBool()),
      })),
      defaultMiningSpeed: r.readF32(),
      damagePerBlock: r.readVarInt(),
      canDestroyBlocksInCreative: r.readBool(),
    }),
    (w, value) => {
      writeList(w, value.rules, (x, rule) => {
        writeHolderSet(x, rule.blocks)
        writeOptional(x, rule.speed, (y, speed) => y.writeF32(speed))
        writeOptional(x, rule.correctForDrops, (y, correct) => y.writeBool(correct))
      })
      w.writeF32(value.defaultMiningSpeed).writeVarInt(value.damagePerBlock)
      w.writeBool(value.canDestroyBlocksInCreative)
    },
  ),
  weapon: codec(
    (r) => ({
      itemDamagePerAttack: r.readVarInt(),
      disableBlockingForSeconds: r.readF32(),
    }),
    (w, value) => {
      w.writeVarInt(value.itemDamagePerAttack).writeF32(value.disableBlockingForSeconds)
    },
  ),
  attack_range: codec(
    (r) => ({
      minReach: r.readF32(),
      maxReach: r.readF32(),
      minCreativeReach: r.readF32(),
      maxCreativeReach: r.readF32(),
      hitboxMargin: r.readF32(),
      mobFactor: r.readF32(),
    }),
    (w, value) => {
      w.writeF32(value.minReach)
        .writeF32(value.maxReach)
        .writeF32(value.minCreativeReach)
        .writeF32(value.maxCreativeReach)
        .writeF32(value.hitboxMargin)
        .writeF32(value.mobFactor)
    },
  ),
  enchantable: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  equippable: codec(
    (r) => ({
      slot: readEnum(r, EQUIPMENT_SLOTS, "equipment slot"),
      equipSound: readHolder(r, readCustomSound),
      assetId: readOptional(r, (x) => x.readString()),
      cameraOverlay: readOptional(r, (x) => x.readString()),
      allowedEntities: readOptional(r, readHolderSet),
      dispensable: r.readBool(),
      swappable: r.readBool(),
      damageOnHurt: r.readBool(),
      equipOnInteract: r.readBool(),
      canBeSheared: r.readBool(),
      shearingSound: readHolder(r, readCustomSound),
    }),
    (w, value) => {
      writeEnum(w, EQUIPMENT_SLOTS, value.slot, "equipment slot")
      writeHolder(w, value.equipSound, writeCustomSound)
      writeOptional(w, value.assetId, (x, id) => x.writeString(id))
      writeOptional(w, value.cameraOverlay, (x, id) => x.writeString(id))
      writeOptional(w, value.allowedEntities, writeHolderSet)
      w.writeBool(value.dispensable)
        .writeBool(value.swappable)
        .writeBool(value.damageOnHurt)
        .writeBool(value.equipOnInteract)
        .writeBool(value.canBeSheared)
      writeHolder(w, value.shearingSound, writeCustomSound)
    },
  ),
  repairable: codec(
    (r) => ({ items: readHolderSet(r) }),
    (w, value) => writeHolderSet(w, value.items),
  ),
  glider: codec(
    () => true,
    () => {},
  ),
  tooltip_style: codec(
    (r) => r.readString(),
    (w, value) => w.writeString(value),
  ),
  death_protection: codec(
    (r) => ({ deathEffects: readList(r, readConsumeEffect) }),
    (w, value) => writeList(w, value.deathEffects, writeConsumeEffect),
  ),
  blocks_attacks: codec(
    (r) => ({
      blockDelaySeconds: r.readF32(),
      disableCooldownScale: r.readF32(),
      damageReductions: readList(r, (x) => ({
        horizontalBlockingAngle: x.readF32(),
        kind: readOptional(x, readHolderSet),
        base: x.readF32(),
        factor: x.readF32(),
      })),
      itemDamage: { threshold: r.readF32(), base: r.readF32(), factor: r.readF32() },
      bypassedBy: readOptional(r, readHolderSet),
      blockSound: readOptional(r, (x) => readHolder(x, readCustomSound)),
      disabledSound: readOptional(r, (x) => readHolder(x, readCustomSound)),
    }),
    (w, value) => {
      w.writeF32(value.blockDelaySeconds).writeF32(value.disableCooldownScale)
      writeList(w, value.damageReductions, (x, reduction) => {
        x.writeF32(reduction.horizontalBlockingAngle)
        writeOptional(x, reduction.kind, writeHolderSet)
        x.writeF32(reduction.base).writeF32(reduction.factor)
      })
      w.writeF32(value.itemDamage.threshold).writeF32(value.itemDamage.base).writeF32(value.itemDamage.factor)
      writeOptional(w, value.bypassedBy, writeHolderSet)
      writeOptional(w, value.blockSound, (x, sound) => writeHolder(x, sound, writeCustomSound))
      writeOptional(w, value.disabledSound, (x, sound) => writeHolder(x, sound, writeCustomSound))
    },
  ),
  piercing_weapon: codec(
    (r) => ({
      dealsKnockback: r.readBool(),
      dismounts: r.readBool(),
      sound: readOptional(r, (x) => readHolder(x, readCustomSound)),
      hitSound: readOptional(r, (x) => readHolder(x, readCustomSound)),
    }),
    (w, value) => {
      w.writeBool(value.dealsKnockback).writeBool(value.dismounts)
      writeOptional(w, value.sound, (x, sound) => writeHolder(x, sound, writeCustomSound))
      writeOptional(w, value.hitSound, (x, sound) => writeHolder(x, sound, writeCustomSound))
    },
  ),
  kinetic_weapon: codec(
    (r) => {
      const readCondition = (x: Reader) => ({
        maxDurationTicks: x.readVarInt(),
        minSpeed: x.readF32(),
        minRelativeSpeed: x.readF32(),
      })
      return {
        contactCooldownTicks: r.readVarInt(),
        delayTicks: r.readVarInt(),
        dismountConditions: readOptional(r, readCondition),
        knockbackConditions: readOptional(r, readCondition),
        damageConditions: readOptional(r, readCondition),
        forwardMovement: r.readF32(),
        damageMultiplier: r.readF32(),
        sound: readOptional(r, (x) => readHolder(x, readCustomSound)),
        hitSound: readOptional(r, (x) => readHolder(x, readCustomSound)),
      }
    },
    (w, value) => {
      const writeCondition = (
        x: Writer,
        condition: { maxDurationTicks: number; minSpeed: number; minRelativeSpeed: number },
      ) => {
        x.writeVarInt(condition.maxDurationTicks).writeF32(condition.minSpeed).writeF32(condition.minRelativeSpeed)
      }
      w.writeVarInt(value.contactCooldownTicks).writeVarInt(value.delayTicks)
      writeOptional(w, value.dismountConditions, writeCondition)
      writeOptional(w, value.knockbackConditions, writeCondition)
      writeOptional(w, value.damageConditions, writeCondition)
      w.writeF32(value.forwardMovement).writeF32(value.damageMultiplier)
      writeOptional(w, value.sound, (x, sound) => writeHolder(x, sound, writeCustomSound))
      writeOptional(w, value.hitSound, (x, sound) => writeHolder(x, sound, writeCustomSound))
    },
  ),
  attack_animation: codec(readSwingAnimation, writeSwingAnimation),
  interact_animation: codec(readSwingAnimation, writeSwingAnimation),
  additional_trade_cost: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  block_transformer: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  villager_food: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  stored_enchantments: codec(
    (r) =>
      readMap(
        r,
        (x) => x.readVarInt(),
        (x) => x.readVarInt(),
      ),
    (w, value) =>
      writeMap(
        w,
        value,
        (x, key) => x.writeVarInt(key),
        (x, level) => x.writeVarInt(level),
      ),
  ),
  dye: codec(
    (r) => readEnum(r, DYE_COLORS, "dye color"),
    (w, value) => writeEnum(w, DYE_COLORS, value, "dye color"),
  ),
  dyed_color: codec(
    (r) => r.readI32(),
    (w, value) => w.writeI32(value),
  ),
  map_id: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  map_decorations: codec(readAnonymousNbt, writeAnonymousNbt),
  map_post_processing: codec(
    (r) => readEnum(r, MAP_POST_PROCESSING, "map post processing"),
    (w, value) => writeEnum(w, MAP_POST_PROCESSING, value, "map post processing"),
  ),
  charged_projectiles: codec(
    (r) => readList(r, readItemStackTemplate),
    (w, value) => writeList(w, value, writeItemStackTemplate),
  ),
  bundle_contents: codec(
    (r) => readList(r, readItemStackTemplate),
    (w, value) => writeList(w, value, writeItemStackTemplate),
  ),
  potion_contents: codec(
    (r) => ({
      potion: readOptional(r, (x) => x.readVarInt()),
      customColor: readOptional(r, (x) => x.readI32()),
      customEffects: readList(r, readMobEffectInstance),
      customName: readOptional(r, (x) => x.readString()),
    }),
    (w, value) => {
      writeOptional(w, value.potion, (x, potion) => x.writeVarInt(potion))
      writeOptional(w, value.customColor, (x, color) => x.writeI32(color))
      writeList(w, value.customEffects, writeMobEffectInstance)
      writeOptional(w, value.customName, (x, name) => x.writeString(name))
    },
  ),
  potion_duration_scale: codec(
    (r) => r.readF32(),
    (w, value) => w.writeF32(value),
  ),
  suspicious_stew_effects: codec(
    (r) => readList(r, (x) => ({ effect: x.readVarInt(), duration: x.readVarIntSigned() })),
    (w, value) =>
      writeList(w, value, (x, effect) => {
        x.writeVarInt(effect.effect).writeVarInt(effect.duration)
      }),
  ),
  writable_book_content: codec(
    (r) => ({ pages: readList(r, (x) => readFilterable(x, (y) => y.readString())) }),
    (w, value) => writeList(w, value.pages, (x, page) => writeFilterable(x, page, (y, s) => y.writeString(s))),
  ),
  written_book_content: codec(
    (r) => ({
      title: readFilterable(r, (x) => x.readString(32)),
      author: r.readString(),
      generation: r.readVarInt(),
      pages: readList(r, (x) => readFilterable(x, readText)),
      resolved: r.readBool(),
    }),
    (w, value) => {
      writeFilterable(w, value.title, (x, title) => x.writeString(title))
      w.writeString(value.author).writeVarInt(value.generation)
      writeList(w, value.pages, (x, page) => writeFilterable(x, page, writeText))
      w.writeBool(value.resolved)
    },
  ),
  trim: codec(
    (r) => ({ material: r.readVarInt(), pattern: r.readVarInt() }),
    (w, value) => w.writeVarInt(value.material).writeVarInt(value.pattern),
  ),
  debug_stick_state: codec(readAnonymousNbt, writeAnonymousNbt),
  entity_data: codec(
    (r) => ({ id: r.readVarInt(), data: readAnonymousNbt(r) }),
    (w, value) => {
      w.writeVarInt(value.id)
      writeAnonymousNbt(w, value.data)
    },
  ),
  bucket_entity_data: codec(readAnonymousNbt, writeAnonymousNbt),
  block_entity_data: codec(
    (r) => ({ id: r.readVarInt(), data: readAnonymousNbt(r) }),
    (w, value) => {
      w.writeVarInt(value.id)
      writeAnonymousNbt(w, value.data)
    },
  ),
  instrument: codec(
    (r) => readHolder(r, readInstrumentData),
    (w, value) => writeHolder(w, value, writeInstrumentData),
  ),
  provides_trim_material: codec(
    (r) => readHolder(r, readTrimMaterialData),
    (w, value) => writeHolder(w, value, writeTrimMaterialData),
  ),
  ominous_bottle_amplifier: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  jukebox_playable: codec(
    (r) => readHolder(r, readJukeboxSongData),
    (w, value) => writeHolder(w, value, writeJukeboxSongData),
  ),
  provides_banner_patterns: codec(
    (r) => readHolderSet(r),
    (w, value) => writeHolderSet(w, value),
  ),
  recipes: codec(
    (r) => readList(r, (x) => x.readString()),
    (w, value) => writeList(w, value, (x, id) => x.writeString(id)),
  ),
  lodestone_tracker: codec(
    (r) => ({
      target: readOptional(r, (x) => ({ dimension: x.readString(), pos: x.readPosition() })),
      tracked: r.readBool(),
    }),
    (w, value) => {
      writeOptional(w, value.target, (x, target) => {
        x.writeString(target.dimension).writePosition(target.pos)
      })
      w.writeBool(value.tracked)
    },
  ),
  firework_explosion: codec(readFireworkExplosion, writeFireworkExplosion),
  fireworks: codec(
    (r) => ({
      flightDuration: r.readVarInt(),
      explosions: readList(r, readFireworkExplosion),
    }),
    (w, value) => {
      w.writeVarInt(value.flightDuration)
      writeList(w, value.explosions, writeFireworkExplosion)
    },
  ),
  profile: codec(
    (r) => {
      const kind = r.readVarInt()
      const profile: ProfileComponent["profile"] =
        kind === 0
          ? {
              type: "partial",
              name: readOptional(r, (x) => x.readString(16)),
              id: readOptional(r, (x) => x.readUUID()),
              properties: readProfileProperties(r),
            }
          : {
              type: "full",
              uuid: r.readUUID(),
              name: r.readString(16),
              properties: readProfileProperties(r),
            }
      return {
        profile,
        skin: {
          texture: readOptional(r, readResourceTexture),
          cape: readOptional(r, readResourceTexture),
          elytra: readOptional(r, readResourceTexture),
          model: readOptional(r, (x) => readEnum(x, PLAYER_MODEL_TYPES, "player model type")),
        },
      }
    },
    (w, value) => {
      if (value.profile.type === "partial") {
        w.writeVarInt(0)
        writeOptional(w, value.profile.name, (x, name) => x.writeString(name))
        writeOptional(w, value.profile.id, (x, id) => x.writeUUID(id))
        writeProfileProperties(w, value.profile.properties)
      } else {
        w.writeVarInt(1)
        w.writeUUID(value.profile.uuid).writeString(value.profile.name)
        writeProfileProperties(w, value.profile.properties)
      }
      writeOptional(w, value.skin.texture, writeResourceTexture)
      writeOptional(w, value.skin.cape, writeResourceTexture)
      writeOptional(w, value.skin.elytra, writeResourceTexture)
      writeOptional(w, value.skin.model, (x, model) => writeEnum(x, PLAYER_MODEL_TYPES, model, "player model type"))
    },
  ),
  note_block_sound: codec(
    (r) => r.readString(),
    (w, value) => w.writeString(value),
  ),
  banner_patterns: codec(
    (r) => readList(r, (x) => ({ pattern: x.readVarInt(), color: x.readVarInt() })),
    (w, value) =>
      writeList(w, value, (x, layer) => {
        x.writeVarInt(layer.pattern).writeVarInt(layer.color)
      }),
  ),
  base_color: codec(
    (r) => readEnum(r, DYE_COLORS, "dye color"),
    (w, value) => writeEnum(w, DYE_COLORS, value, "dye color"),
  ),
  pot_decorations: codec(
    (r) => ({
      back: readOptional(r, readItemStackTemplate),
      left: readOptional(r, readItemStackTemplate),
      right: readOptional(r, readItemStackTemplate),
      front: readOptional(r, readItemStackTemplate),
    }),
    (w, value) => {
      writeOptional(w, value.back, writeItemStackTemplate)
      writeOptional(w, value.left, writeItemStackTemplate)
      writeOptional(w, value.right, writeItemStackTemplate)
      writeOptional(w, value.front, writeItemStackTemplate)
    },
  ),
  container: codec(
    // vanilla ItemContainerContents: per-slot optional templates
    (r) => readList(r, (x) => readOptional(x, readItemStackTemplate)),
    (w, value) => writeList(w, value, (x, item) => writeOptional(x, item, writeItemStackTemplate)),
  ),
  block_state: codec(
    (r) => {
      const state: Record<string, string> = {}
      const length = r.readVarInt()
      if (length > r.remaining) throw new ProtocolError(`invalid block state length ${length}`)
      for (let i = 0; i < length; i++) state[r.readString()] = r.readString()
      return state
    },
    (w, value) => {
      const entries = Object.entries(value)
      w.writeVarInt(entries.length)
      for (const [key, val] of entries) w.writeString(key).writeString(val)
    },
  ),
  bees: codec(
    (r) =>
      readList(r, (x) => ({
        entityData: { id: x.readVarInt(), data: readAnonymousNbt(x) },
        ticksInHive: x.readVarInt(),
        minTicksInHive: x.readVarInt(),
      })),
    (w, value) =>
      writeList(w, value, (x, bee) => {
        x.writeVarInt(bee.entityData.id)
        writeAnonymousNbt(x, bee.entityData.data)
        x.writeVarInt(bee.ticksInHive).writeVarInt(bee.minTicksInHive)
      }),
  ),
  sulfur_cube_content: codec(readItemStackTemplate, writeItemStackTemplate),
  lock: codec(
    (r) => r.readString(),
    (w, value) => w.writeString(value),
  ),
  container_loot: codec(readAnonymousNbt, writeAnonymousNbt),
  break_sound: codec(
    (r) => readHolder(r, readCustomSound),
    (w, value) => writeHolder(w, value, writeCustomSound),
  ),
  compostable: codec(
    (r) => ({ layers: readResolvableInt(r) }),
    (w, value) => writeResolvableInt(w, value.layers),
  ),
  cooking_fuel: codec(
    (r) => ({
      burnTime: readResolvableInt(r),
      speedMultiplier: readResolvableFloat(r),
    }),
    (w, value) => {
      writeResolvableInt(w, value.burnTime)
      writeResolvableFloat(w, value.speedMultiplier)
    },
  ),
  brewing_fuel: codec(
    (r) => ({
      uses: readResolvableInt(r),
      speedMultiplier: readResolvableFloat(r),
    }),
    (w, value) => {
      writeResolvableInt(w, value.uses)
      writeResolvableFloat(w, value.speedMultiplier)
    },
  ),
  mob_visibility: codec(
    (r) => ({
      targetingEntityTypes: readHolderSet(r),
      visibility: r.readF32(),
    }),
    (w, value) => {
      writeHolderSet(w, value.targetingEntityTypes)
      w.writeF32(value.visibility)
    },
  ),
  "villager/variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "wolf/variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "wolf/sound_variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "wolf/collar": codec(
    (r) => readEnum(r, DYE_COLORS, "dye color"),
    (w, value) => writeEnum(w, DYE_COLORS, value, "dye color"),
  ),
  "fox/variant": codec(
    (r) => readEnum(r, FOX_VARIANTS, "fox variant"),
    (w, value) => writeEnum(w, FOX_VARIANTS, value, "fox variant"),
  ),
  "salmon/size": codec(
    (r) => readEnum(r, SALMON_SIZES, "salmon size"),
    (w, value) => writeEnum(w, SALMON_SIZES, value, "salmon size"),
  ),
  "parrot/variant": codec(
    (r) => readEnum(r, PARROT_VARIANTS, "parrot variant"),
    (w, value) => writeEnum(w, PARROT_VARIANTS, value, "parrot variant"),
  ),
  "tropical_fish/pattern": codec(
    (r) => readEnum(r, TROPICAL_FISH_PATTERNS, "tropical fish pattern"),
    (w, value) => writeEnum(w, TROPICAL_FISH_PATTERNS, value, "tropical fish pattern"),
  ),
  "tropical_fish/base_color": codec(
    (r) => readEnum(r, DYE_COLORS, "dye color"),
    (w, value) => writeEnum(w, DYE_COLORS, value, "dye color"),
  ),
  "tropical_fish/pattern_color": codec(
    (r) => readEnum(r, DYE_COLORS, "dye color"),
    (w, value) => writeEnum(w, DYE_COLORS, value, "dye color"),
  ),
  "mooshroom/variant": codec(
    (r) => readEnum(r, MOOSHROOM_VARIANTS, "mooshroom variant"),
    (w, value) => writeEnum(w, MOOSHROOM_VARIANTS, value, "mooshroom variant"),
  ),
  "rabbit/variant": codec(
    (r) => readEnum(r, RABBIT_VARIANTS, "rabbit variant"),
    (w, value) => writeEnum(w, RABBIT_VARIANTS, value, "rabbit variant"),
  ),
  "pig/variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "pig/sound_variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "cow/variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "cow/sound_variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "chicken/variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "chicken/sound_variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "zombie_nautilus/variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "frog/variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "horse/variant": codec(
    (r) => readEnum(r, HORSE_VARIANTS, "horse variant"),
    (w, value) => writeEnum(w, HORSE_VARIANTS, value, "horse variant"),
  ),
  "painting/variant": codec(
    (r) => readHolder(r, readPaintingVariantData),
    (w, value) => writeHolder(w, value, writePaintingVariantData),
  ),
  "llama/variant": codec(
    (r) => readEnum(r, LLAMA_VARIANTS, "llama variant"),
    (w, value) => writeEnum(w, LLAMA_VARIANTS, value, "llama variant"),
  ),
  "axolotl/variant": codec(
    (r) => readEnum(r, AXOLOTL_VARIANTS, "axolotl variant"),
    (w, value) => writeEnum(w, AXOLOTL_VARIANTS, value, "axolotl variant"),
  ),
  "cat/variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "cat/sound_variant": codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  "cat/collar": codec(
    (r) => readEnum(r, DYE_COLORS, "dye color"),
    (w, value) => writeEnum(w, DYE_COLORS, value, "dye color"),
  ),
  "sheep/color": codec(
    (r) => readEnum(r, DYE_COLORS, "dye color"),
    (w, value) => writeEnum(w, DYE_COLORS, value, "dye color"),
  ),
  "shulker/color": codec(
    (r) => readEnum(r, DYE_COLORS, "dye color"),
    (w, value) => writeEnum(w, DYE_COLORS, value, "dye color"),
  ),
  provides_pottery_pattern: codec(
    (r) => r.readVarInt(),
    (w, value) => w.writeVarInt(value),
  ),
  sign_text_front: codec(
    (r) => ({ value: readSignText(r) }),
    (w, value) => writeSignText(w, value.value),
  ),
  sign_text_back: codec(
    (r) => ({ value: readSignText(r) }),
    (w, value) => writeSignText(w, value.value),
  ),
  waxed: codec(
    () => true,
    () => {},
  ),
  "cushion/color": codec(
    (r) => readEnum(r, DYE_COLORS, "dye color"),
    (w, value) => writeEnum(w, DYE_COLORS, value, "dye color"),
  ),
}

const COMPONENT_CODECS: readonly (ComponentCodec | undefined)[] = ComponentTypes.all.map(
  ({ name }) => COMPONENT_CODECS_BY_NAME[name],
)

export function readDataComponentPatch(reader: Reader): DataComponentPatch {
  const addedCount = reader.readVarInt()
  const removedCount = reader.readVarInt()
  if (addedCount < 0 || removedCount < 0 || addedCount + removedCount > reader.remaining)
    throw new ProtocolError(`invalid component patch counts ${addedCount}/${removedCount}`)
  const patch = new DataComponentPatch()

  for (let i = 0; i < addedCount; i++) {
    const id = reader.readVarInt()
    const definition = COMPONENT_CODECS[id]
    if (!definition) throw new UnsupportedComponentError(id)
    patch.added.set(id, definition.read(reader))
  }

  for (let i = 0; i < removedCount; i++) {
    const id = reader.readVarInt()
    if (ComponentTypes.byId[id]?.name === undefined) throw new UnsupportedComponentError(id)
    patch.removed.add(id)
  }

  return patch
}

export function writeDataComponentPatch(writer: Writer, patch: DataComponentPatch): void {
  writer.writeVarInt(patch.added.size)
  writer.writeVarInt(patch.removed.size)

  for (const [id, value] of patch.added) {
    const definition = COMPONENT_CODECS[id]
    if (!definition) throw new UnsupportedComponentError(id)
    writer.writeVarInt(id)
    definition.write(writer, value)
  }

  for (const id of patch.removed) {
    if (ComponentTypes.byId[id]?.name === undefined) throw new UnsupportedComponentError(id)
    writer.writeVarInt(id)
  }
}
