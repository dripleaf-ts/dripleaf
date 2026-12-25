import {
  PlayServerboundPlaceRecipePacket,
  PlayServerboundRecipeBookChangeSettingsPacket,
  PlayServerboundRecipeBookSeenRecipePacket,
  Items,
} from "@dripleaf/protocol"
import { defaultContainerId, type ContainerHost } from "./containers"
import { defaultItemTags, smeltingStation, type FurnaceStation, type ItemTags } from "./item-tags"
import type { PlayClientboundRecipeBookAddPacket, PlayClientboundRecipeBookSettingsPacket } from "@dripleaf/protocol"

type RecipeBookAddValue = PlayClientboundRecipeBookAddPacket["data"]
type RecipeBookSettingsValue = PlayClientboundRecipeBookSettingsPacket["data"]
type RecipeEntry = RecipeBookAddValue["entries"][number]
export type RecipeDisplay = RecipeEntry["display"]
export type RecipeSlotDisplay = NonNullable<RecipeDisplay["ingredients"]>[number]

export function slotDisplayItemIds(slot: RecipeSlotDisplay | undefined, tags: ItemTags = defaultItemTags): number[] {
  if (!slot) return []
  switch (slot.kind) {
    case 2:
    case 3:
      return slotDisplayItemIds(slot.value, tags)
    case 4:
      return slot.item === undefined ? [] : [slot.item]
    case 5:
      return slot.template ? [slot.template.id] : []
    case 6:
      if (!slot.tag) return []
      return slot.tag.named ? tags.items(slot.tag.key) : [...slot.tag.values]
    case 7:
      return [...slotDisplayItemIds(slot.dye, tags), ...slotDisplayItemIds(slot.target, tags)]
    case 8:
      return [...slotDisplayItemIds(slot.base, tags), ...slotDisplayItemIds(slot.material, tags)]
    case 9:
      return [...slotDisplayItemIds(slot.input, tags), ...slotDisplayItemIds(slot.remainder, tags)]
    case 10:
      return (slot.values ?? []).flatMap((value) => slotDisplayItemIds(value, tags))
    default:
      return []
  }
}

export function recipeOutputItemIds(display: RecipeDisplay, tags: ItemTags = defaultItemTags): number[] {
  return slotDisplayItemIds(display.result, tags)
}

export function recipeIngredientItemIds(display: RecipeDisplay, tags: ItemTags = defaultItemTags): number[] {
  const slots = [
    ...(display.ingredients ?? []),
    display.ingredient,
    display.input,
    display.template,
    display.base,
    display.addition,
  ]
  return slots.flatMap((slot) => slotDisplayItemIds(slot, tags))
}

function slotDisplayTag(slot: RecipeSlotDisplay | undefined): string | undefined {
  if (!slot) return undefined
  switch (slot.kind) {
    case 2:
    case 3:
      return slotDisplayTag(slot.value)
    case 6:
      return slot.tag?.named ? slot.tag.key : undefined
    case 7:
      return slotDisplayTag(slot.dye) ?? slotDisplayTag(slot.target)
    case 8:
      return slotDisplayTag(slot.base) ?? slotDisplayTag(slot.material)
    case 9:
      return slotDisplayTag(slot.input)
    case 10:
      for (const value of slot.values ?? []) {
        const tag = slotDisplayTag(value)
        if (tag) return tag
      }
      return undefined
    default:
      return undefined
  }
}

function recipeIngredientTags(display: RecipeDisplay): (string | undefined)[] {
  return [
    ...(display.ingredients ?? []),
    display.ingredient,
    display.input,
    display.template,
    display.base,
    display.addition,
  ].map(slotDisplayTag)
}

export const RecipeBookType = {
  Crafting: 0,
  Furnace: 1,
  BlastFurnace: 2,
  Smoker: 3,
} as const
export type RecipeBookType = (typeof RecipeBookType)[keyof typeof RecipeBookType]

export function recipeStation(display: RecipeDisplay, tags: ItemTags = defaultItemTags): FurnaceStation | undefined {
  if (display.kind !== 2) return undefined
  const id = slotDisplayItemIds(display.station, tags)[0]
  const name = id === undefined ? undefined : Items.byId[id]?.name
  return name === "furnace" || name === "blast_furnace" || name === "smoker" ? name : undefined
}

export { smeltingStation }

export interface BookSettings {
  craftingOpen: boolean
  craftingFiltering: boolean
  furnaceOpen: boolean
  furnaceFiltering: boolean
  blastFurnaceOpen: boolean
  blastFurnaceFiltering: boolean
  smokerOpen: boolean
  smokerFiltering: boolean
}

export class RecipeBook {
  readonly entries = new Map<number, RecipeEntry>()
  settings: BookSettings = {
    craftingOpen: false,
    craftingFiltering: true,
    furnaceOpen: false,
    furnaceFiltering: true,
    blastFurnaceOpen: false,
    blastFurnaceFiltering: true,
    smokerOpen: false,
    smokerFiltering: true,
  }

  constructor(
    private readonly host: ContainerHost,
    readonly itemTags: ItemTags = defaultItemTags,
  ) {}

  reset(): void {
    this.entries.clear()
    this.settings = {
      craftingOpen: false,
      craftingFiltering: true,
      furnaceOpen: false,
      furnaceFiltering: true,
      blastFurnaceOpen: false,
      blastFurnaceFiltering: true,
      smokerOpen: false,
      smokerFiltering: true,
    }
  }

  handleAdd(packet: RecipeBookAddValue): void {
    if (packet.replace) this.entries.clear()
    for (const entry of packet.entries) this.entries.set(entry.id, entry)
  }

  handleRemove(packet: { recipes: readonly number[] }): void {
    for (const id of packet.recipes) this.entries.delete(id)
  }

  handleSettings(packet: RecipeBookSettingsValue | { bookType: number; open: boolean; filtering: boolean }): void {
    if ("bookType" in packet) {
      switch (packet.bookType) {
        case RecipeBookType.Crafting:
          this.settings.craftingOpen = packet.open
          this.settings.craftingFiltering = packet.filtering
          return
        case RecipeBookType.Furnace:
          this.settings.furnaceOpen = packet.open
          this.settings.furnaceFiltering = packet.filtering
          return
        case RecipeBookType.BlastFurnace:
          this.settings.blastFurnaceOpen = packet.open
          this.settings.blastFurnaceFiltering = packet.filtering
          return
        case RecipeBookType.Smoker:
          this.settings.smokerOpen = packet.open
          this.settings.smokerFiltering = packet.filtering
          return
      }
      return
    }
    Object.assign(this.settings, packet)
  }

  get(id: number): RecipeEntry | undefined {
    return this.entries.get(id)
  }

  find(predicate: (entry: RecipeEntry) => boolean): RecipeEntry | undefined {
    for (const entry of this.entries.values()) if (predicate(entry)) return entry
    return undefined
  }

  findAllByOutput(itemId: number): RecipeEntry[] {
    const matches: RecipeEntry[] = []
    for (const entry of this.entries.values()) {
      if (recipeOutputItemIds(entry.display, this.itemTags).includes(itemId)) matches.push(entry)
    }
    return matches
  }

  findByOutput(itemId: number): RecipeEntry | undefined {
    return this.find((entry) => recipeOutputItemIds(entry.display, this.itemTags).includes(itemId))
  }

  findAllByIngredient(itemId: number): RecipeEntry[] {
    const matches: RecipeEntry[] = []
    for (const entry of this.entries.values()) {
      if (recipeIngredientItemIds(entry.display, this.itemTags).includes(itemId)) matches.push(entry)
    }
    return matches
  }

  findByIngredient(itemId: number): RecipeEntry | undefined {
    return this.find((entry) => recipeIngredientItemIds(entry.display, this.itemTags).includes(itemId))
  }

  findAllByIngredientTag(tag: string): RecipeEntry[] {
    const key = tag.includes(":") ? tag : `minecraft:${tag}`
    const matches: RecipeEntry[] = []
    for (const entry of this.entries.values()) {
      if (recipeIngredientTags(entry.display).some((value) => value === key)) matches.push(entry)
    }
    return matches
  }

  findSmeltingRecipes(menuType: number): RecipeEntry[] {
    const station = smeltingStation(menuType)
    if (!station) return []
    const matches: RecipeEntry[] = []
    for (const entry of this.entries.values()) {
      if (recipeStation(entry.display, this.itemTags) === station) matches.push(entry)
    }
    return matches
  }

  updateRecipesData: { itemSets: { id: string; items: number[] }[]; stonecutter: unknown[] } | null = null

  handleUpdateRecipes(packet: { itemSets: { id: string; items: number[] }[]; stonecutter: unknown[] }): void {
    this.updateRecipesData = packet
  }

  canSmelt(menuType: number, itemId: number): boolean {
    const station = smeltingStation(menuType)
    if (!station) return false
    // recipe-book ownership never gates smelting input slots: fall back to
    // tags even when some recipes for the station are loaded
    const recipes = this.findSmeltingRecipes(menuType)
    if (recipes.some((entry) => recipeIngredientItemIds(entry.display, this.itemTags).includes(itemId))) return true
    return this.itemTags.canSmeltAt(station, itemId)
  }

  place(recipe: number, shiftDown = false, containerId = defaultContainerId(this.host)): void {
    this.host.connection.send(new PlayServerboundPlaceRecipePacket({ containerId, recipe, shiftDown }))
  }

  setSettings(bookType: RecipeBookType, open: boolean, filtering: boolean): void {
    this.host.connection.send(new PlayServerboundRecipeBookChangeSettingsPacket({ bookType, open, filtering }))
    this.handleSettings({ bookType, open, filtering })
  }

  markSeen(recipe: number): void {
    this.host.connection.send(new PlayServerboundRecipeBookSeenRecipePacket({ recipe }))
  }
}

export function placeRecipe(
  host: ContainerHost,
  recipe: number,
  shiftDown = false,
  containerId = defaultContainerId(host),
): void {
  host.connection.send(new PlayServerboundPlaceRecipePacket({ containerId, recipe, shiftDown }))
}

export function setRecipeBookSettings(
  host: ContainerHost,
  bookType: RecipeBookType,
  open: boolean,
  filtering: boolean,
): void {
  host.connection.send(new PlayServerboundRecipeBookChangeSettingsPacket({ bookType, open, filtering }))
}

export interface BrewingRecipe {
  input: number
  ingredient: number
  output?: number
}

export interface BrewingCheck {
  ok: boolean

  status: "ok" | "invalid" | "unknown"
}

export function validateBrewing(
  potion: number,
  ingredient: number,
  recipes: readonly BrewingRecipe[] = [],
): BrewingCheck {
  if (recipes.length === 0) return { ok: true, status: "unknown" }
  const match = recipes.some((recipe) => recipe.input === potion && recipe.ingredient === ingredient)
  return match ? { ok: true, status: "ok" } : { ok: false, status: "invalid" }
}

export type { RecipeEntry, RecipeBookAddValue, RecipeBookSettingsValue }
