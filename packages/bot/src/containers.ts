import {
  ComponentTypes,
  DataComponentPatch,
  ItemStack as ItemStackClass,
  PlayServerboundContainerClickPacket,
  PlayServerboundContainerClosePacket,
  PlayServerboundSetCarriedItemPacket,
  PlayServerboundSetCreativeModeSlotPacket,
  Items,
  Menus,
  type ItemStack,
  type SendablePacket,
} from "@dripleaf/protocol"
import { defaultItemTags, smeltingStation, type ItemTags } from "./item-tags"

export interface ContainerInventory {
  slots: (ItemStack | null)[]
  cursor: ItemStack | null
  windows: Map<number, (ItemStack | null)[]>
  stateIds: Map<number, number>
  data: Map<number, Map<number, number>>
  selectedSlot?: number
}

export interface ContainerHost {
  inventory: ContainerInventory

  openContainer?: { containerId: number; menuType?: number }
  readonly itemTags?: ItemTags
  readonly recipeBook?: ClickOptions["recipeBook"]
  readonly gameMode?: string
  connection: { send(packet: SendablePacket<"toServer">): void }
}

export const PLAYER_WINDOW = 0
export const PLAYER_WINDOW_SLOTS = 46

export const OUTSIDE_SLOT = -999

export const ClickMode = {
  Left: 0,
  Right: 1,
  Shift: 2,
  NumberKey: 3,
  Drop: 4,
  Drag: 5,
  DoubleClick: 6,
  Clone: 7,
} as const
export type ClickMode = (typeof ClickMode)[keyof typeof ClickMode]

export const ClickType = {
  Pickup: 0,
  QuickMove: 1,
  Swap: 2,
  Clone: 3,
  Throw: 4,
  QuickCraft: 5,
  PickupAll: 6,
} as const

export const DragKind = { Left: 0, Right: 4, Middle: 8 } as const
export type DragKind = keyof typeof DragKind | (typeof DragKind)[keyof typeof DragKind]

export interface ClickOptions {
  key?: number

  all?: boolean

  creative?: boolean

  menuType?: number

  itemTags?: ItemTags

  recipeBook?: { canSmelt(menuType: number, itemId: number): boolean }
}

export interface ClickValue {
  containerId: number
  stateId: number
  slot: number
  button: number
  mode: number

  changedSlots: { slot: number; item: ItemStack | null }[]

  carried: ItemStack | null
}

export const PLAYER_MENU = {
  craftResult: 0,
  craftStart: 1,
  craftEnd: 4,
  armorStart: 5,
  armorEnd: 8,
  inventoryStart: 9,
  inventoryEnd: 35,
  hotbarStart: 36,
  hotbarEnd: 44,
  offhand: 45,
} as const

export interface SlotRegion {
  start: number
  end: number
}

export interface MenuLayout {
  menuType: number
  name: string
  containerSlots: number
  playerStart: number
  container: SlotRegion
  main: SlotRegion
  hotbar: SlotRegion
  result?: SlotRegion
  crafting?: SlotRegion
  armor?: SlotRegion
  offhand?: number
  inputs: SlotRegion[]

  slotMaxStack?: (slot: number) => number

  toggleHotbar: boolean
}

const region = (start: number, count: number): SlotRegion => ({ start, end: start + count - 1 })

const playerRegions = (playerStart: number) => ({
  playerStart,
  main: region(playerStart, 27),
  hotbar: region(playerStart + 27, 9),
})

export const PLAYER_MENU_LAYOUT: MenuLayout = {
  menuType: -1,
  name: "player",
  containerSlots: 9,
  ...playerRegions(PLAYER_MENU.inventoryStart),
  container: region(0, 9),
  result: region(PLAYER_MENU.craftResult, 1),
  crafting: region(PLAYER_MENU.craftStart, 4),
  armor: region(PLAYER_MENU.armorStart, 4),
  offhand: PLAYER_MENU.offhand,
  inputs: [],
  toggleHotbar: false,
}

export const MENU_CONTAINER_SLOTS = [
  9, 18, 27, 36, 45, 54, 9, 9, 3, 1, 3, 5, 10, 2, 3, 3, 5, 1, 4, 3, 27, 4, 3, 3, 2,
] as const

function containerLayout(menuType: number, inputs: SlotRegion[], extra: Partial<MenuLayout> = {}): MenuLayout {
  const containerSlots = MENU_CONTAINER_SLOTS[menuType] ?? 0
  const playerStart = containerSlots
  return {
    menuType,
    name: Menus.byId[menuType]?.name ?? `menu_${menuType}`,
    containerSlots,
    ...playerRegions(playerStart),
    container: region(0, containerSlots),
    inputs,
    toggleHotbar: true,
    ...extra,
  }
}

export const MENU_LAYOUTS: readonly MenuLayout[] = [
  ...Array.from({ length: 6 }, (_, row) => containerLayout(row, [region(0, (row + 1) * 9)])),
  containerLayout(6, [region(0, 9)]),
  containerLayout(7, [region(0, 9)], { slotMaxStack: () => 1 }),
  containerLayout(8, [region(0, 2)], { result: region(2, 1) }),
  containerLayout(9, [region(0, 1)], { toggleHotbar: false }),
  containerLayout(10, [region(0, 2)], { result: region(2, 1) }),
  containerLayout(11, [region(0, 5)]),
  containerLayout(12, [region(1, 9)], { result: region(0, 1), crafting: region(1, 9) }),
  containerLayout(13, [region(0, 2)]),
  containerLayout(14, [region(0, 2)], { result: region(2, 1) }),
  containerLayout(15, [region(0, 2)], { result: region(2, 1) }),
  containerLayout(16, [region(0, 5)]),
  containerLayout(17, [region(0, 1)]),
  containerLayout(18, [region(0, 3)], { result: region(3, 1) }),
  containerLayout(19, [region(0, 2)], { result: region(2, 1) }),
  containerLayout(20, [region(0, 27)]),
  containerLayout(21, [region(0, 3)], { result: region(3, 1) }),
  containerLayout(22, [region(0, 2)], { result: region(2, 1) }),
  containerLayout(23, [region(0, 2)], { result: region(2, 1) }),
  containerLayout(24, [region(0, 1)], { result: region(1, 1) }),
]

export function menuLayout(menuType: number): MenuLayout | undefined {
  return menuType === -1 ? PLAYER_MENU_LAYOUT : MENU_LAYOUTS[menuType]
}

export function containerSlotsForMenu(menuType: number): number | undefined {
  return MENU_CONTAINER_SLOTS[menuType]
}

export function isHotbarMenuSlot(slot: number): boolean {
  return slot >= PLAYER_MENU.hotbarStart && slot <= PLAYER_MENU.hotbarEnd
}

export function hotbarMenuSlot(index: number): number {
  return PLAYER_MENU.hotbarStart + index
}

export function mainInventoryMenuSlot(index: number): number {
  return PLAYER_MENU.inventoryStart + index
}

export function windowMainSlot(containerSlots: number, index: number): number {
  return containerSlots + index
}

export function windowHotbarSlot(containerSlots: number, index: number): number {
  return containerSlots + 27 + index
}

export function windowSlotToPlayerIndex(windowSlot: number, containerSlots: number): number | null {
  const offset = windowSlot - containerSlots
  if (offset < 0 || offset >= 36) return null
  return offset < 27 ? offset + 9 : offset - 27
}

export function defaultContainerId(host: ContainerHost): number {
  return host.openContainer?.containerId ?? PLAYER_WINDOW
}

export function currentStateId(host: ContainerHost, containerId = defaultContainerId(host)): number {
  return host.inventory.stateIds.get(containerId) ?? 0
}

export function windowSlots(
  host: ContainerHost,
  containerId = defaultContainerId(host),
): (ItemStack | null)[] | undefined {
  return containerId === PLAYER_WINDOW ? host.inventory.slots : host.inventory.windows.get(containerId)
}

export function windowItem(
  host: ContainerHost,
  slot: number,
  containerId = defaultContainerId(host),
): ItemStack | undefined {
  return windowSlots(host, containerId)?.[slot] ?? undefined
}

export function windowData(
  host: ContainerHost,
  containerId = defaultContainerId(host),
): Map<number, number> | undefined {
  return host.inventory.data.get(containerId)
}

const MAX_STACK_SIZE_COMPONENT = 1

// vanilla per-item stack sizes for stacks that don't carry the component
// (locally built/ghost stacks); everything else defaults to 64
const STACK_16 = new Set(["egg", "blue_egg", "brown_egg", "snowball", "ender_pearl", "bucket", "honey_bottle"])
const STACK_1_SUFFIXES = [
  "_sword",
  "_shovel",
  "_pickaxe",
  "_axe",
  "_hoe",
  "_helmet",
  "_chestplate",
  "_leggings",
  "_boots",
  "_horse_armor",
  "_bed",
  "_boat",
  "_raft",
  "_minecart",
]
const STACK_1 = new Set([
  "bow",
  "crossbow",
  "trident",
  "mace",
  "shield",
  "elytra",
  "totem_of_undying",
  "flint_and_steel",
  "fishing_rod",
  "shears",
  "brush",
  "spyglass",
  "carrot_on_a_stick",
  "warped_fungus_on_a_stick",
  "writable_book",
  "written_book",
  "enchanted_book",
  "knowledge_book",
  "debug_stick",
  "milk_bucket",
  "water_bucket",
  "lava_bucket",
  "powder_snow_bucket",
  "pufferfish_bucket",
  "salmon_bucket",
  "cod_bucket",
  "tropical_fish_bucket",
  "axolotl_bucket",
  "tadpole_bucket",
  "potion",
  "splash_potion",
  "lingering_potion",
])

function defaultStackSize(item: ItemStack): number {
  const name = Items.byId[item.id]?.name
  if (!name) return 64
  if (STACK_16.has(name) || name.endsWith("_sign") || name.endsWith("_hanging_sign") || name.endsWith("_banner"))
    return 16
  if (STACK_1.has(name) || STACK_1_SUFFIXES.some((suffix) => name.endsWith(suffix))) return 1
  return 64
}

export function stackMaxCount(item: ItemStack): number {
  const value = item.patch.added.get(MAX_STACK_SIZE_COMPONENT)
  return typeof value === "number" && value > 0 ? value : defaultStackSize(item)
}

// structural equality for component values: JSON.stringify is wrong here
// (Maps/Sets serialize to {}, bigints throw, key order matters)
function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== typeof b || a === null || b === null) return false
  if (a instanceof Uint8Array || b instanceof Uint8Array) {
    return a instanceof Uint8Array && b instanceof Uint8Array && a.length === b.length && a.every((v, i) => v === b[i])
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => valuesEqual(v, b[i]))
  }
  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map && b instanceof Map) || a.size !== b.size) return false
    for (const [key, value] of a) {
      if (b.has(key)) {
        if (!valuesEqual(value, b.get(key))) return false
      } else {
        let matched = false
        for (const [otherKey, otherValue] of b) {
          if (valuesEqual(key, otherKey) && valuesEqual(value, otherValue)) {
            matched = true
            break
          }
        }
        if (!matched) return false
      }
    }
    return true
  }
  if (a instanceof Set || b instanceof Set) {
    if (!(a instanceof Set && b instanceof Set) || a.size !== b.size) return false
    for (const value of a) {
      let matched = false
      for (const other of b) {
        if (valuesEqual(value, other)) {
          matched = true
          break
        }
      }
      if (!matched) return false
    }
    return true
  }
  if (typeof a === "object") {
    const aKeys = Object.keys(a)
    const bKeys = Object.keys(b as object)
    if (aKeys.length !== bKeys.length) return false
    return aKeys.every(
      (key) =>
        Object.hasOwn(b as object, key) &&
        valuesEqual((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  }
  return false
}

function patchEquals(a: ItemStack["patch"], b: ItemStack["patch"]): boolean {
  if (a.added.size !== b.added.size || a.removed.size !== b.removed.size) return false
  for (const [id, value] of a.added) {
    if (!b.added.has(id)) return false
    if (!valuesEqual(value, b.added.get(id))) return false
  }
  for (const id of a.removed) if (!b.removed.has(id)) return false
  return true
}

export function stacksEqual(a: ItemStack | null, b: ItemStack | null): boolean {
  return !!a && !!b && a.id === b.id && patchEquals(a.patch, b.patch)
}

function withCount(item: ItemStack, count: number): ItemStack | null {
  return count <= 0 ? null : { id: item.id, count, patch: item.patch }
}

const BUNDLE_CONTENTS_COMPONENT = ComponentTypes.byName["bundle_contents"]?.id

function isBundleStack(stack: ItemStack | null): boolean {
  if (!stack) return false
  const name = Items.byId[stack.id]?.name
  return name === "bundle" || (name !== undefined && name.endsWith("_bundle"))
}

function bundleContentsOf(stack: ItemStack | null): ItemStack[] | null {
  if (!isBundleStack(stack)) return null
  if (BUNDLE_CONTENTS_COMPONENT === undefined) return []
  const value = stack!.patch.added.get(BUNDLE_CONTENTS_COMPONENT)
  return Array.isArray(value) ? (value as ItemStack[]) : []
}

function withBundleContents(stack: ItemStack, contents: ItemStack[]): ItemStack {
  const patch = new DataComponentPatch(new Map(stack.patch.added), new Set(stack.patch.removed))
  if (BUNDLE_CONTENTS_COMPONENT !== undefined) patch.added.set(BUNDLE_CONTENTS_COMPONENT, contents)
  return new ItemStackClass(stack.id, stack.count, patch)
}

function bundleWeight(contents: readonly ItemStack[]): number {
  return contents.reduce((sum, item) => sum + Math.max(0, item.count), 0)
}

function insertIntoBundle(bundle: ItemStack, item: ItemStack): { bundle: ItemStack; remainder: ItemStack | null } {
  const contents = [...(bundleContentsOf(bundle) ?? [])]
  let remaining: ItemStack | null = item
  const weight = bundleWeight(contents)
  const capacity = 64 - weight
  if (capacity <= 0) return { bundle, remainder: item }
  for (let i = 0; i < contents.length && remaining; i++) {
    const existing = contents[i]!
    if (!stacksEqual(existing, remaining)) continue
    const room = Math.min(stackMaxCount(existing) - existing.count, capacity - (item.count - remaining.count))
    if (room <= 0) continue
    const moved = Math.min(room, remaining.count)
    contents[i] = withCount(existing, existing.count + moved)!
    remaining = withCount(remaining, remaining.count - moved)!
  }
  if (remaining) {
    const moved = Math.min(remaining.count, capacity - (item.count - remaining.count))
    if (moved > 0) {
      contents.push(withCount(remaining, moved)!)
      remaining = withCount(remaining, remaining.count - moved)
    }
  }
  return { bundle: withBundleContents(bundle, contents), remainder: remaining }
}

function extractFromBundle(bundle: ItemStack): { bundle: ItemStack; extracted: ItemStack } | null {
  const contents = bundleContentsOf(bundle)
  if (!contents || contents.length === 0) return null
  const extracted = contents[contents.length - 1]!
  return { bundle: withBundleContents(bundle, contents.slice(0, -1)), extracted }
}

function inRegion(slot: number, region: SlotRegion | undefined): boolean {
  return !!region && slot >= region.start && slot <= region.end
}

function slotStackLimit(layout: MenuLayout, slot: number, item: ItemStack): number {
  return Math.min(stackMaxCount(item), layout.slotMaxStack?.(slot) ?? 64)
}

function genericLayout(containerSlots: number): MenuLayout {
  const playerStart = containerSlots
  return {
    menuType: -2,
    name: `generic_${containerSlots}`,
    containerSlots,
    ...playerRegions(playerStart),
    container: region(0, containerSlots),
    inputs: [region(0, containerSlots)],
    toggleHotbar: true,
  }
}

function resolveLayout(containerId: number, slotCount: number, menuType?: number): MenuLayout {
  if (containerId === PLAYER_WINDOW) return PLAYER_MENU_LAYOUT
  const candidate = menuType !== undefined ? menuLayout(menuType) : undefined
  // open-container windows carry main+hotbar (36) plus the offhand slot (37)
  if (candidate && (slotCount === candidate.containerSlots + 36 || slotCount === candidate.containerSlots + 37))
    return candidate
  const containerSlots = Math.max(0, slotCount - 36)

  return MENU_LAYOUTS.find((layout) => layout.containerSlots === containerSlots) ?? genericLayout(containerSlots)
}

function hotbarSlotFor(containerId: number, slotCount: number, key: number): number {
  return containerId === PLAYER_WINDOW ? PLAYER_MENU.hotbarStart + key : slotCount - 9 + key
}

export function clickParams(mode: ClickMode, options: ClickOptions = {}): { button: number; type: number } {
  switch (mode) {
    case ClickMode.Left:
      return { button: 0, type: ClickType.Pickup }
    case ClickMode.Right:
      return { button: 1, type: ClickType.Pickup }
    case ClickMode.Shift:
      return { button: 0, type: ClickType.QuickMove }
    case ClickMode.NumberKey:
      return { button: options.key ?? 0, type: ClickType.Swap }
    case ClickMode.Drop:
      return { button: options.all ? 1 : 0, type: ClickType.Throw }
    case ClickMode.Drag:
      return { button: DragKind.Left, type: ClickType.QuickCraft }
    case ClickMode.DoubleClick:
      return { button: 0, type: ClickType.PickupAll }
    case ClickMode.Clone:
      return { button: 2, type: ClickType.Clone }
  }
}

// armor slot index by item: 0 helmet, 1 chestplate, 2 leggings, 3 boots
function armorKindOf(item: ItemStack | null): number {
  if (!item) return -1
  const name = Items.byId[item.id]?.name
  if (!name) return -1
  if (name.endsWith("_helmet") || name === "turtle_helmet" || name === "carved_pumpkin") return 0
  if (/_head$/.test(name) || name === "player_head" || name.endsWith("_skull")) return 0
  if (name.endsWith("_chestplate") || name === "elytra") return 1
  if (name.endsWith("_leggings")) return 2
  if (name.endsWith("_boots")) return 3
  return -1
}

function canPlaceInSlot(layout: MenuLayout, slot: number, item: ItemStack | null): boolean {
  if (inRegion(slot, layout.result)) return false
  if (item && layout.armor && inRegion(slot, layout.armor)) {
    return armorKindOf(item) === slot - layout.armor.start
  }
  return true
}

function moveInto(
  slots: (ItemStack | null)[],
  moving: ItemStack | null,
  target: SlotRegion,
  layout: MenuLayout,
  mergeOnly = false,
): ItemStack | null {
  let left = moving
  if (!left) return null

  for (let slot = target.start; slot <= target.end && left; slot++) {
    if (!canPlaceInSlot(layout, slot, left)) continue
    const existing = slots[slot] ?? null
    if (!existing || !stacksEqual(existing, left)) continue
    const room = slotStackLimit(layout, slot, existing) - existing.count
    if (room <= 0) continue
    const moved = Math.min(room, left.count)
    slots[slot] = withCount(existing, existing.count + moved)
    left = withCount(left, left.count - moved)
  }
  if (mergeOnly) return left
  for (let slot = target.start; slot <= target.end && left; slot++) {
    if (slots[slot] || !canPlaceInSlot(layout, slot, left)) continue
    const moved = Math.min(slotStackLimit(layout, slot, left), left.count)
    slots[slot] = withCount(left, moved)
    left = withCount(left, left.count - moved)
  }
  return left
}

const BREWING_MENU = 11
const ANVIL_MENU = 8
const ENCHANTING_MENU = 13
const SMITHING_MENU = 21

function itemRoute(
  layout: MenuLayout,
  item: ItemStack,
  tags: ItemTags,
  recipeBook?: { canSmelt(menuType: number, itemId: number): boolean },
): SlotRegion[] | "player" | undefined {
  const station = smeltingStation(layout.menuType)
  if (station) {
    if (recipeBook) {
      if (recipeBook.canSmelt(layout.menuType, item.id)) return [region(0, 1)]
      if (tags.isFuel(item.id)) return [region(1, 1)]

      return "player"
    }

    if (tags.isSmeltable(item.id)) return [region(0, 1)]
    if (tags.isFuel(item.id)) return [region(1, 1)]
    return undefined
  }
  switch (layout.menuType) {
    case BREWING_MENU:
      if (tags.isPotion(item.id)) return [region(0, 3)]
      if (tags.isBrewingFuel(item.id)) return [region(4, 1)]
      if (tags.isBrewingIngredient(item.id)) return [region(3, 1)]

      return [region(3, 1)]
    case ANVIL_MENU:
      return tags.isDurable(item.id) ? [region(0, 1)] : [region(1, 1)]
    case ENCHANTING_MENU:
      if (Items.byId[item.id]?.name === "lapis_lazuli") return [region(1, 1)]
      return tags.isDurable(item.id) ? [region(0, 1)] : undefined
    case SMITHING_MENU:
      if (tags.isSmithingTemplate(item.id)) return [region(0, 1)]
      if (tags.isTrimMaterial(item.id)) return [region(2, 1)]
      return tags.isDurable(item.id) ? [region(1, 1)] : undefined
    default:
      return undefined
  }
}

function quickMoveTargets(
  layout: MenuLayout,
  slot: number,
  item: ItemStack | null,
  tags: ItemTags,
  recipeBook?: { canSmelt(menuType: number, itemId: number): boolean },
): SlotRegion[] {
  const playerish = inRegion(slot, layout.main) || inRegion(slot, layout.hotbar)

  if (layout === PLAYER_MENU_LAYOUT) {
    const other = inRegion(slot, layout.main)
      ? [layout.hotbar]
      : inRegion(slot, layout.hotbar)
        ? [layout.main]
        : [layout.main, layout.hotbar]
    // shift-clicking armor in the player menu equips it when the slot is free
    if (item && layout.armor && (inRegion(slot, layout.main) || inRegion(slot, layout.hotbar))) {
      const kind = armorKindOf(item)
      if (kind >= 0) return [region(layout.armor.start + kind, 1), ...other]
    }
    return other
  }

  if (!playerish) return [layout.main, layout.hotbar]
  if (item) {
    const routed = itemRoute(layout, item, tags, recipeBook)
    if (routed === "player") return [layout.main, layout.hotbar]
    if (routed) return routed
  }
  const targets = layout.inputs.slice()
  if (layout.toggleHotbar) {
    targets.push(inRegion(slot, layout.hotbar) ? layout.main : layout.hotbar)
  }
  return targets
}

interface SimulatedClick {
  cursor: ItemStack | null
  slots: (ItemStack | null)[]
}

function simulateClick(
  slots: (ItemStack | null)[],
  cursor: ItemStack | null,
  slot: number,
  mode: ClickMode,
  options: ClickOptions,
  containerId: number,
): SimulatedClick {
  const next = slots.slice()
  let held = cursor && cursor.count > 0 ? cursor : null
  const inWindow = slot >= 0 && slot < next.length
  let target = inWindow ? (next[slot] ?? null) : null
  if (target && target.count <= 0) target = null
  const layout = resolveLayout(containerId, next.length, options.menuType)

  const placeable = canPlaceInSlot(layout, slot, held)

  switch (mode) {
    case ClickMode.Left:
      if (!inWindow) {
        held = null
      } else if (held && target && placeable && bundleContentsOf(target) && !bundleContentsOf(held)) {
        const inserted = insertIntoBundle(target, held)
        next[slot] = inserted.bundle
        held = inserted.remainder
      } else if (held && target && placeable && bundleContentsOf(held) && !bundleContentsOf(target)) {
        const inserted = insertIntoBundle(held, target)
        held = inserted.bundle
        next[slot] = inserted.remainder
      } else if (!held) {
        // left-clicking a bundle picks up the whole bundle; only
        // right-click extracts the selected item (see Right below)
        held = target
        next[slot] = null
      } else if (!placeable) {
      } else if (!target) {
        const moved = Math.min(slotStackLimit(layout, slot, held), held.count)
        next[slot] = withCount(held, moved)
        held = withCount(held, held.count - moved)
      } else if (stacksEqual(held, target)) {
        const room = slotStackLimit(layout, slot, target) - target.count
        const moved = Math.min(room, held.count)
        if (moved > 0) {
          next[slot] = withCount(target, target.count + moved)
          held = withCount(held, held.count - moved)
        }
      } else {
        next[slot] = held
        held = target
      }
      break
    case ClickMode.Right:
      if (!inWindow) {
        if (held) held = withCount(held, held.count - 1)
      } else if (held && target && placeable && bundleContentsOf(target) && !bundleContentsOf(held)) {
        const inserted = insertIntoBundle(target, withCount(held, 1)!)
        next[slot] = inserted.bundle
        held = withCount(held, held.count - 1)
      } else if (held && target && placeable && bundleContentsOf(held) && !bundleContentsOf(target)) {
        const inserted = insertIntoBundle(held, withCount(target, 1)!)
        held = inserted.bundle
        if (!inserted.remainder) next[slot] = withCount(target, target.count - 1)
      } else if (!held && target && bundleContentsOf(target)) {
        const extracted = extractFromBundle(target)
        if (extracted) {
          held = extracted.extracted
          next[slot] = extracted.bundle
        }
      } else if (!held) {
        if (target) {
          const taken = Math.ceil(target.count / 2)
          held = withCount(target, taken)
          next[slot] = withCount(target, target.count - taken)
        }
      } else if (!placeable) {
      } else if (!target) {
        next[slot] = withCount(held, 1)
        held = withCount(held, held.count - 1)
      } else if (stacksEqual(held, target) && target.count < slotStackLimit(layout, slot, target)) {
        next[slot] = withCount(target, target.count + 1)
        held = withCount(held, held.count - 1)
      }
      break
    case ClickMode.Shift:
      if (inWindow && target) {
        let left: ItemStack | null = target
        next[slot] = null
        const tags = options.itemTags ?? defaultItemTags
        const targets = quickMoveTargets(layout, slot, target, tags, options.recipeBook)
        // vanilla moveItemStackTo merges into existing stacks across the
        // whole range before claiming any empty slot
        for (const targetRegion of targets) {
          if (!left) break
          left = moveInto(next, left, targetRegion, layout, true)
        }
        for (const targetRegion of targets) {
          if (!left) break
          left = moveInto(next, left, targetRegion, layout)
        }
        next[slot] = left
      }
      break
    case ClickMode.DoubleClick:
      // outside-window double-click does not collect (vanilla handles -999
      // before the click-type switch)
      if (held && inWindow) {
        const filter = held
        const cap = stackMaxCount(filter)
        let count = filter.count
        for (let i = 0; i < next.length && count < cap; i++) {
          if (inRegion(i, layout.result)) continue
          const existing = next[i] ?? null
          if (!existing || !stacksEqual(existing, filter)) continue
          const moved = Math.min(cap - count, existing.count)
          next[i] = withCount(existing, existing.count - moved)
          count += moved
        }
        held = withCount(filter, count)
      }
      break
    case ClickMode.Clone:
      // vanilla clone: creative only, and only with an empty cursor
      if (options.creative && !held && inWindow && target) {
        held = withCount(target, stackMaxCount(target))
      }
      break
    case ClickMode.Drop:
      if (!inWindow) {
        if (held) held = options.all ? null : withCount(held, held.count - 1)
      } else if (target) {
        next[slot] = options.all ? null : withCount(target, target.count - 1)
      }
      break
    case ClickMode.NumberKey: {
      const key = options.key ?? 0
      // F-key (40) swaps with the offhand in the player menu
      const hotbar =
        key === 40 && containerId === PLAYER_WINDOW ? PLAYER_MENU.offhand : hotbarSlotFor(containerId, next.length, key)
      if (inWindow && hotbar >= 0 && hotbar < next.length) {
        const swap = next[hotbar] ?? null
        if (canPlaceInSlot(layout, slot, swap)) {
          next[hotbar] = target
          next[slot] = swap
        }
      }
      break
    }
  }
  return { cursor: held, slots: next }
}

function changedSlots(
  before: (ItemStack | null)[],
  after: (ItemStack | null)[],
): { slot: number; item: ItemStack | null }[] {
  const changes: { slot: number; item: ItemStack | null }[] = []
  for (let slot = 0; slot < after.length; slot++) {
    const oldItem = before[slot] ?? null
    const newItem = after[slot] ?? null
    if (oldItem === newItem) continue
    if (
      oldItem &&
      newItem &&
      oldItem.id === newItem.id &&
      oldItem.count === newItem.count &&
      oldItem.patch === newItem.patch
    ) {
      continue
    }
    changes.push({ slot, item: newItem })
  }
  return changes
}

export function clickValue(
  host: ContainerHost,
  slot: number,
  mode: ClickMode,
  options: ClickOptions = {},
  containerId = defaultContainerId(host),
): ClickValue {
  if (mode === ClickMode.Drag) throw new Error("use dragSlots for quick-craft clicks")
  const { button, type } = clickParams(mode, options)
  const before = windowSlots(host, containerId) ?? []
  const simulated = simulateClick(
    before,
    host.inventory.cursor,
    slot,
    mode,
    {
      menuType: host.openContainer?.containerId === containerId ? host.openContainer.menuType : undefined,
      itemTags: host.itemTags,
      recipeBook: host.recipeBook,
      creative: host.gameMode === "creative",
      ...options,
    },
    containerId,
  )
  return {
    containerId,
    stateId: currentStateId(host, containerId),
    slot,
    button,
    mode: type,
    changedSlots: changedSlots(before, simulated.slots),
    carried: simulated.cursor,
  }
}

export function clickWindow(
  host: ContainerHost,
  slot: number,
  mode: ClickMode,
  options: ClickOptions = {},
  containerId = defaultContainerId(host),
): ClickValue {
  const value = clickValue(host, slot, mode, options, containerId)
  host.connection.send(new PlayServerboundContainerClickPacket(value))
  applyClickPrediction(host, value)
  return value
}

export function clickOutside(
  host: ContainerHost,
  rightClick = false,
  containerId = defaultContainerId(host),
): ClickValue {
  const value = clickValue(host, OUTSIDE_SLOT, rightClick ? ClickMode.Right : ClickMode.Left, {}, containerId)
  host.connection.send(new PlayServerboundContainerClickPacket(value))
  applyClickPrediction(host, value)
  return value
}

export function drag(
  host: ContainerHost,
  slots: readonly number[],
  kind: DragKind = "Left",
  containerId = defaultContainerId(host),
): ClickValue[] {
  const start = typeof kind === "number" ? kind : DragKind[kind]
  const stateId = currentStateId(host, containerId)
  const window = (windowSlots(host, containerId) ?? []).slice()
  const menuType = host.openContainer?.containerId === containerId ? host.openContainer.menuType : undefined
  const layout = resolveLayout(containerId, window.length, menuType)
  let held = host.inventory.cursor
  const values: ClickValue[] = []

  const send = (slot: number, button: number, changes: ClickValue["changedSlots"]) => {
    const value: ClickValue = {
      containerId,
      stateId,
      slot,
      button,
      mode: ClickType.QuickCraft,
      changedSlots: changes,
      carried: held,
    }
    values.push(value)
    host.connection.send(new PlayServerboundContainerClickPacket(value))
    applyClickPrediction(host, value)
  }

  send(OUTSIDE_SLOT, start, [])
  const selected = new Set<number>()
  for (const slot of slots) {
    if (
      held &&
      (start !== DragKind.Middle || host.gameMode === "creative") &&
      slot >= 0 &&
      slot < window.length &&
      canPlaceInSlot(layout, slot, held)
    ) {
      const target = window[slot] ?? null
      if (
        (!target || (stacksEqual(held, target) && target.count <= stackMaxCount(held))) &&
        (start === DragKind.Middle || held.count > selected.size)
      ) {
        selected.add(slot)
      }
    }
    send(slot, start + 1, [])
  }

  const before = window.slice()
  if (held && selected.size === 1 && start !== DragKind.Middle) {
    const slot = selected.values().next().value!
    const result = simulateClick(
      window,
      held,
      slot,
      start === DragKind.Left ? ClickMode.Left : ClickMode.Right,
      { menuType },
      containerId,
    )
    for (let i = 0; i < result.slots.length; i++) window[i] = result.slots[i]
    held = result.cursor
  } else if (held && selected.size > 1) {
    const source = held
    const wanted =
      start === DragKind.Left
        ? Math.floor(source.count / selected.size)
        : start === DragKind.Right
          ? 1
          : stackMaxCount(source)
    let remaining = source.count
    for (const slot of selected) {
      const target = window[slot] ?? null
      const count = target?.count ?? 0
      const next = Math.min(count + wanted, slotStackLimit(layout, slot, source))
      if (next <= count) continue
      window[slot] = withCount(source, next)
      // middle-drag clones in creative: the cursor stack is never consumed
      if (start !== DragKind.Middle) remaining -= next - count
    }
    held = start === DragKind.Middle ? source : withCount(source, remaining)
  }
  send(OUTSIDE_SLOT, start + 2, changedSlots(before, window))
  return values
}

function applyClickPrediction(host: ContainerHost, value: ClickValue): void {
  const slots = windowSlots(host, value.containerId)
  if (slots) {
    const layout = resolveLayout(value.containerId, slots.length)
    for (const change of value.changedSlots) {
      slots[change.slot] = change.item
      if (value.containerId !== PLAYER_WINDOW) {
        const playerIndex = windowSlotToPlayerIndex(change.slot, layout.containerSlots)
        if (playerIndex !== null) {
          const playerSlot = playerIndex < 9 ? playerIndex + 36 : playerIndex
          host.inventory.slots[playerSlot] = change.item
        }
      }
    }
  }
  host.inventory.cursor = value.carried
}

export function close(host: ContainerHost, containerId = defaultContainerId(host)): void {
  host.connection.send(new PlayServerboundContainerClosePacket({ containerId }))
  // vanilla doesn't echo a close we initiated, so drop it locally or
  // clickSlot keeps defaulting to the dead window
  if (host.openContainer?.containerId === containerId) host.openContainer = undefined
}

export function selectHotbar(host: ContainerHost, slot: number): void {
  host.connection.send(new PlayServerboundSetCarriedItemPacket({ slot }))
  host.inventory.selectedSlot = slot
}

// inventory index (0-8 hotbar, 9-35 main, 36-39 armor, 40 offhand) to
// player-menu slot index; the creative-slot packet uses inventory indexes
export function inventorySlotToMenuSlot(slot: number): number {
  if (slot >= 0 && slot <= 8) return 36 + slot
  if (slot >= 9 && slot <= 35) return slot
  if (slot >= 36 && slot <= 39) return slot - 31
  if (slot === 40) return 45
  return -1
}

export function setCreativeSlot(host: ContainerHost, slot: number, item: ItemStack | null): void {
  host.connection.send(new PlayServerboundSetCreativeModeSlotPacket({ slot, item }))
  // creative slot sets apply immediately on the server; predict the same
  // locally so following clicks don't use stale state
  if (host.gameMode === "creative") {
    const menuSlot = inventorySlotToMenuSlot(slot)
    if (menuSlot >= 0 && menuSlot < host.inventory.slots.length) host.inventory.slots[menuSlot] = item
  }
}
