import { Items } from "@dripleaf/protocol"
import type { PlayClientboundUpdateTagsPacket } from "@dripleaf/protocol"

type UpdateTagsValue = PlayClientboundUpdateTagsPacket["data"]
export type TagGroup = UpdateTagsValue["tags"][number]["tags"][number]
export type TagEntry = UpdateTagsValue["tags"][number]

const ITEM_REGISTRY = "minecraft:item"

function tagKey(name: string): string {
  return name.includes(":") ? name : `minecraft:${name}`
}

function registryKey(name: string): string {
  return name.includes(":") ? name : `minecraft:${name}`
}

const names = (...items: string[]): Set<number> => {
  const ids = new Set<number>()
  for (const name of items) {
    const id = Items.byName(name)?.id
    if (id !== undefined) ids.add(id)
  }
  return ids
}

const FALLBACK_FUEL = names(
  "coal",
  "charcoal",
  "coal_block",
  "stick",
  "bowl",
  "blaze_rod",
  "lava_bucket",
  "dried_kelp_block",
  "bamboo",
  "dead_bush",
  "short_dry_grass",
  "tall_dry_grass",
  "scaffolding",
  "ladder",
  "chest",
  "trapped_chest",
  "crafting_table",
  "furnace",
  "bookshelf",
  "note_block",
  "jukebox",
  "cartography_table",
  "fletching_table",
  "smithing_table",
  "loom",
  "barrel",
  "beehive",
  "bee_nest",
  "wooden_sword",
  "wooden_shovel",
  "wooden_pickaxe",
  "wooden_axe",
  "wooden_hoe",
  "wooden_spear",
)

const FUEL_TAGS = [
  "coals",
  "logs_that_burn",
  "planks",
  "wooden_slabs",
  "wooden_stairs",
  "wooden_fences",
  "wooden_fence_gates",
  "wooden_doors",
  "wooden_trapdoors",
  "wooden_buttons",
  "wooden_pressure_plates",
  "saplings",
  "bamboo_blocks",
]

const FALLBACK_SMOKER = names(
  "potato",
  "porkchop",
  "beef",
  "chicken",
  "mutton",
  "rabbit",
  "cod",
  "salmon",
  "tropical_fish",
  "kelp",
)

const BLAST_NAME =
  /^(?:raw_(?:iron|copper|gold)|ancient_debris|(?:iron|gold|copper|netherite|chainmail)_(?:sword|pickaxe|axe|shovel|hoe|spear|helmet|chestplate|leggings|boots|horse_armor))$/

const FALLBACK_BREWING_INGREDIENTS = names(
  "nether_wart",
  "redstone",
  "glowstone_dust",
  "fermented_spider_eye",
  "gunpowder",
  "dragon_breath",
  "sugar",
  "rabbit_foot",
  "glistering_melon_slice",
  "spider_eye",
  "pufferfish",
  "magma_cream",
  "phantom_membrane",
  "turtle_helmet",
  "golden_carrot",
  "breeze_rod",
)

export type FurnaceStation = "furnace" | "blast_furnace" | "smoker"

const SMELTING_MENUS: Record<number, FurnaceStation> = {
  10: "blast_furnace",
  14: "furnace",
  22: "smoker",
}

export function smeltingStation(menuType: number): FurnaceStation | undefined {
  return SMELTING_MENUS[menuType]
}

const FALLBACK_SMELTABLE = names(
  "cobblestone",
  "cobbled_deepslate",
  "sandstone",
  "red_sandstone",
  "sand",
  "red_sand",
  "clay_ball",
  "clay",
  "netherrack",
  "wet_sponge",
  "cactus",
  "kelp",
  "sea_pickle",
  "potato",
  "porkchop",
  "beef",
  "chicken",
  "mutton",
  "rabbit",
  "cod",
  "salmon",
  "tropical_fish",
)

const SMELTABLE_SUFFIXES = ["_ore"]

const FALLBACK_LOGS = /(?:^|_)(?:log|wood|stem|hyphae)$/
const FALLBACK_PLANKS = /_planks$/

export class ItemTags {
  private readonly byTag = new Map<string, Set<number>>()
  private readonly byItem = new Map<number, Set<string>>()

  applyUpdateTags(packet: UpdateTagsValue): void {
    const entries = packet.tags.filter((entry) => registryKey(entry.id) === ITEM_REGISTRY)
    if (entries.length === 0) return

    this.clear()
    for (const entry of entries) {
      for (const tag of entry.tags) this.add(tag.name, tag.elements)
    }
  }

  clear(): void {
    this.byTag.clear()
    this.byItem.clear()
  }

  add(tag: string, elements: Iterable<number>): void {
    const key = tagKey(tag)
    let items = this.byTag.get(key)
    if (!items) {
      items = new Set()
      this.byTag.set(key, items)
    }
    for (const id of elements) {
      items.add(id)
      let tags = this.byItem.get(id)
      if (!tags) {
        tags = new Set()
        this.byItem.set(id, tags)
      }
      tags.add(key)
    }
  }

  has(tag: string, item: number): boolean {
    return this.byTag.get(tagKey(tag))?.has(item) ?? false
  }

  items(tag: string): number[] {
    return [...(this.byTag.get(tagKey(tag)) ?? [])]
  }

  tagsFor(item: number): string[] {
    return [...(this.byItem.get(item) ?? [])]
  }

  private any(tagList: readonly string[], item: number): boolean {
    return tagList.some((tag) => this.has(tag, item))
  }

  private nonFlammableWood(item: number): boolean {
    if (this.has("non_flammable_wood", item)) return true
    const name = Items.byId(item)?.name
    return name !== undefined && /^(?:crimson|warped)_/.test(name)
  }

  isFuel(item: number): boolean {
    // crimson/warped wood sits in the planks/wooden_* tags but burns 0 ticks
    if (this.nonFlammableWood(item)) return false
    if (this.any(FUEL_TAGS, item)) return true
    if (FALLBACK_FUEL.has(item)) return true
    const name = Items.byId(item)?.name
    if (name === undefined) return false
    if (name.endsWith("_sapling") || name === "mangrove_propagule") return true
    if (
      name.endsWith("_carpet") ||
      name.endsWith("_wool") ||
      name.endsWith("_banner") ||
      name.endsWith("_boat") ||
      name.endsWith("_raft")
    )
      return true
    if (name.endsWith("_sign") || name.endsWith("_hanging_sign")) return true
    return this.isLog(item) || this.isPlanks(item)
  }

  isSmeltable(item: number): boolean {
    if (this.has("smeltables", item) || this.has("smeltable", item)) return true
    if (this.has("smelts_to_glass", item) || this.has("ores", item)) return true
    if (FALLBACK_SMELTABLE.has(item)) return true
    if (this.isLog(item) && !this.nonFlammableWood(item)) return true
    const name = Items.byId(item)?.name
    return name !== undefined && SMELTABLE_SUFFIXES.some((suffix) => name.endsWith(suffix))
  }

  canSmeltAt(station: FurnaceStation, item: number): boolean {
    const name = Items.byId(item)?.name
    switch (station) {
      case "furnace":
        return this.isSmeltable(item)
      case "smoker":
        if (!this.isSmeltable(item)) return false
        if (this.has("smoker_smeltables", item)) return true
        return FALLBACK_SMOKER.has(item)
      case "blast_furnace":
        if (this.has("blast_furnace_smeltables", item)) return true
        if (this.has("ores", item)) return true
        if (name === undefined) return false
        return name.endsWith("_ore") || BLAST_NAME.test(name)
    }
  }

  isLog(item: number): boolean {
    if (this.has("logs", item) || this.has("logs_that_burn", item)) return true
    const name = Items.byId(item)?.name
    return name !== undefined && FALLBACK_LOGS.test(name)
  }

  isPlanks(item: number): boolean {
    if (this.has("planks", item)) return true
    const name = Items.byId(item)?.name
    return name !== undefined && FALLBACK_PLANKS.test(name)
  }

  isPotion(item: number): boolean {
    if (this.has("brewing_potion_inputs", item)) return true
    const name = Items.byId(item)?.name
    return name === "potion" || name === "splash_potion" || name === "lingering_potion" || name === "glass_bottle"
  }

  isBrewingFuel(item: number): boolean {
    return Items.byId(item)?.name === "blaze_powder"
  }

  isBrewingIngredient(item: number): boolean {
    if (this.isPotion(item) || this.isBrewingFuel(item)) return false
    return this.has("brewing_ingredients", item) || FALLBACK_BREWING_INGREDIENTS.has(item)
  }

  isDurable(item: number): boolean {
    return this.has("enchantable/durability", item) || this.has("enchantable/armor", item)
  }

  isTrimMaterial(item: number): boolean {
    return this.has("trim_materials", item)
  }

  isSmithingTemplate(item: number): boolean {
    const name = Items.byId(item)?.name
    return name !== undefined && name.endsWith("_smithing_template")
  }
}

export const defaultItemTags = new ItemTags()

export function applyUpdateTags(packet: UpdateTagsValue, tags: ItemTags = defaultItemTags): ItemTags {
  tags.applyUpdateTags(packet)
  return tags
}
