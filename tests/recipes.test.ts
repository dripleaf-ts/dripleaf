import { describe, expect, test } from "bun:test"
import type { SendablePacket } from "../packages/protocol/src/packets"
import {
  PlayServerboundPlaceRecipePacket,
  PlayServerboundRecipeBookChangeSettingsPacket,
  PlayServerboundRecipeBookSeenRecipePacket,
} from "@dripleaf/protocol"
import { Items } from "@dripleaf/registry"
import type { ContainerHost, ContainerInventory } from "../packages/bot/src/containers"
import { ItemTags } from "../packages/bot/src/item-tags"
import {
  RecipeBook,
  RecipeBookType,
  placeRecipe,
  recipeIngredientItemIds,
  recipeOutputItemIds,
  recipeStation,
  setRecipeBookSettings,
  slotDisplayItemIds,
  smeltingStation,
  validateBrewing,
  type RecipeEntry,
  type RecipeSlotDisplay,
} from "../packages/bot/src/recipes"

interface Sent {
  name: string
  value: unknown
}

class FakeHost implements ContainerHost {
  readonly inventory: ContainerInventory = {
    slots: Array(46).fill(null),
    cursor: null,
    windows: new Map(),
    stateIds: new Map(),
    data: new Map(),
  }
  readonly sent: Sent[] = []
  openContainer?: { containerId: number }

  readonly connection = {
    send: (packet: SendablePacket): void => {
      this.sent.push({ name: packet.name, value: packet.data })
    },
  }
}

const entry = (id: number): RecipeEntry => ({
  id,
  display: { kind: 0 },
  group: 0,
  category: 0,
  requirements: null,
  flags: 0,
})

const itemSlot = (id: number): RecipeSlotDisplay => ({ kind: 4, item: id })
const tagSlot = (ids: number[]): RecipeSlotDisplay => ({ kind: 6, tag: { named: false, key: "", values: ids } })
const namedTagSlot = (key: string): RecipeSlotDisplay => ({ kind: 6, tag: { named: true, key, values: [] } })
const item = (name: string): number => {
  const found = Items.byName[name]?.id
  if (found === undefined) throw new Error(`no item ${name}`)
  return found
}
const listSlot = (...values: RecipeSlotDisplay[]): RecipeSlotDisplay => ({ kind: 10, values })
const templateSlot = (id: number, count = 1): RecipeSlotDisplay => ({
  kind: 5,
  template: { id, count, patch: { added: new Map(), removed: new Set() } },
})

const shapedEntry = (
  id: number,
  ingredients: RecipeSlotDisplay[],
  result: RecipeSlotDisplay | undefined,
): RecipeEntry => ({
  ...entry(id),
  display: { kind: 0, ingredients, result, station: { kind: 4, item: 99 } },
})

const smeltingEntry = (
  id: number,
  station: string,
  ingredient: RecipeSlotDisplay,
  result: RecipeSlotDisplay,
): RecipeEntry => ({
  ...entry(id),
  display: {
    kind: 2,
    ingredient,
    fuel: tagSlot([]),
    result,
    station: itemSlot(item(station)),
    duration: 200,
    experience: 0.1,
  },
})

describe("recipe book state", () => {
  test("adds entries and replaces the book when asked", () => {
    const host = new FakeHost()
    const book = new RecipeBook(host)

    book.handleAdd({ entries: [entry(1), entry(2)], replace: false })
    expect([...book.entries.keys()]).toEqual([1, 2])

    book.handleAdd({ entries: [entry(3)], replace: true })
    expect([...book.entries.keys()]).toEqual([3])

    book.handleAdd({ entries: [entry(4)], replace: false })
    expect(book.get(4)?.id).toBe(4)
  })

  test("removes entries", () => {
    const host = new FakeHost()
    const book = new RecipeBook(host)
    book.handleAdd({ entries: [entry(1), entry(2), entry(3)], replace: false })
    book.handleRemove({ recipes: [2] })
    expect([...book.entries.keys()]).toEqual([1, 3])
  })

  test("finds an entry", () => {
    const host = new FakeHost()
    const book = new RecipeBook(host)
    book.handleAdd({ entries: [entry(1), entry(2)], replace: false })
    expect(book.find((recipe) => recipe.id === 2)?.id).toBe(2)
    expect(book.find((recipe) => recipe.id === 9)).toBeUndefined()
  })

  test("updates settings from the server packet and from a toggle", () => {
    const host = new FakeHost()
    const book = new RecipeBook(host)

    book.handleSettings({
      craftingOpen: true,
      craftingFiltering: false,
      furnaceOpen: false,
      furnaceFiltering: true,
      blastFurnaceOpen: false,
      blastFurnaceFiltering: true,
      smokerOpen: false,
      smokerFiltering: true,
    })
    expect(book.settings.craftingOpen).toBe(true)
    expect(book.settings.craftingFiltering).toBe(false)

    book.setSettings(RecipeBookType.Furnace, true, false)
    expect(book.settings.furnaceOpen).toBe(true)
    expect(book.settings.furnaceFiltering).toBe(false)
    expect(host.sent[0]).toEqual({
      name: "recipe_book_change_settings",
      value: { bookType: RecipeBookType.Furnace, open: true, filtering: false },
    })
  })
})

describe("recipe search", () => {
  test("resolves slot display kinds to item ids", () => {
    expect(slotDisplayItemIds(itemSlot(5))).toEqual([5])
    expect(slotDisplayItemIds(templateSlot(6))).toEqual([6])
    expect(slotDisplayItemIds(tagSlot([7, 8]))).toEqual([7, 8])
    expect(slotDisplayItemIds(listSlot(itemSlot(9), tagSlot([10])))).toEqual([9, 10])
    expect(slotDisplayItemIds({ kind: 3, value: itemSlot(11), component: 1 })).toEqual([11])
    expect(slotDisplayItemIds({ kind: 0 })).toEqual([])
    expect(slotDisplayItemIds(undefined)).toEqual([])
  })

  test("finds recipes by output across display kinds", () => {
    const host = new FakeHost()
    const book = new RecipeBook(host)
    book.handleAdd({
      entries: [
        shapedEntry(1, [itemSlot(1)], itemSlot(10)),
        shapedEntry(2, [tagSlot([1, 2])], templateSlot(11)),
        shapedEntry(3, [listSlot(itemSlot(1))], listSlot(itemSlot(12), itemSlot(13))),
      ],
      replace: false,
    })

    expect(book.findByOutput(10)?.id).toBe(1)
    expect(book.findByOutput(11)?.id).toBe(2)
    expect(book.findByOutput(13)?.id).toBe(3)
    expect(book.findByOutput(99)).toBeUndefined()
    expect(book.findAllByOutput(12)).toHaveLength(1)
    expect(recipeOutputItemIds(book.get(3)!.display)).toEqual([12, 13])
  })

  test("finds recipes by ingredient", () => {
    const host = new FakeHost()
    const book = new RecipeBook(host)
    book.handleAdd({
      entries: [
        shapedEntry(1, [itemSlot(1), itemSlot(2)], itemSlot(10)),
        shapedEntry(2, [tagSlot([2, 3])], itemSlot(11)),
      ],
      replace: false,
    })

    expect(book.findByIngredient(1)?.id).toBe(1)
    expect(book.findByIngredient(3)?.id).toBe(2)
    expect(book.findAllByIngredient(2).map((recipe) => recipe.id)).toEqual([1, 2])
    expect(book.findByIngredient(99)).toBeUndefined()
    expect(recipeIngredientItemIds(book.get(2)!.display)).toEqual([2, 3])
  })

  test("resolves named tag ingredients through the tag store", () => {
    const oak = item("oak_planks")
    const spruce = item("spruce_planks")
    const tags = new ItemTags()
    tags.add("minecraft:planks", [oak, spruce])

    expect(slotDisplayItemIds(namedTagSlot("minecraft:planks"), tags)).toEqual([oak, spruce])
    expect(slotDisplayItemIds(namedTagSlot("minecraft:missing"), tags)).toEqual([])

    const display = { kind: 0, ingredients: [namedTagSlot("minecraft:planks")], result: itemSlot(2) }
    expect(recipeIngredientItemIds(display, tags)).toEqual([oak, spruce])
  })

  test("finds recipes by named ingredient tag and by resolved item", () => {
    const oak = item("oak_planks")
    const host = new FakeHost()
    const tags = new ItemTags()
    tags.add("minecraft:planks", [oak])
    const book = new RecipeBook(host, tags)
    book.handleAdd({
      entries: [
        shapedEntry(1, [namedTagSlot("minecraft:planks")], itemSlot(10)),
        shapedEntry(2, [itemSlot(oak)], itemSlot(11)),
        shapedEntry(3, [namedTagSlot("minecraft:logs")], itemSlot(12)),
      ],
      replace: false,
    })

    expect(book.findAllByIngredientTag("minecraft:planks").map((recipe) => recipe.id)).toEqual([1])
    expect(book.findAllByIngredientTag("planks").map((recipe) => recipe.id)).toEqual([1])
    expect(book.findAllByIngredient(oak).map((recipe) => recipe.id)).toEqual([1, 2])
  })
})

describe("furnace family recipe filtering", () => {
  const ironOre = () => item("iron_ore")
  const beef = () => item("beef")

  test("classifies smelting displays by their station item", () => {
    const shaped = shapedEntry(1, [itemSlot(ironOre())], itemSlot(2))
    expect(recipeStation(shaped.display)).toBeUndefined()

    expect(recipeStation(smeltingEntry(2, "furnace", itemSlot(ironOre()), itemSlot(3)).display)).toBe("furnace")
    expect(recipeStation(smeltingEntry(3, "blast_furnace", itemSlot(ironOre()), itemSlot(3)).display)).toBe(
      "blast_furnace",
    )
    expect(recipeStation(smeltingEntry(4, "smoker", itemSlot(beef()), itemSlot(3)).display)).toBe("smoker")
    expect(smeltingStation(14)).toBe("furnace")
    expect(smeltingStation(13)).toBeUndefined()
  })

  test("routes each station to only the recipes it owns", () => {
    const host = new FakeHost()
    const book = new RecipeBook(host)
    book.handleAdd({
      entries: [
        smeltingEntry(1, "furnace", itemSlot(ironOre()), itemSlot(item("iron_ingot"))),
        smeltingEntry(2, "blast_furnace", itemSlot(ironOre()), itemSlot(item("iron_ingot"))),
        smeltingEntry(3, "smoker", itemSlot(beef()), itemSlot(item("cooked_beef"))),
      ],
      replace: false,
    })

    expect(book.findSmeltingRecipes(22).map((recipe) => recipe.id)).toEqual([3])
    expect(book.canSmelt(14, ironOre())).toBe(true)
    expect(book.canSmelt(10, ironOre())).toBe(true)
    expect(book.canSmelt(22, beef())).toBe(true)

    expect(book.canSmelt(22, ironOre())).toBe(false)
    expect(book.canSmelt(10, beef())).toBe(false)
    // furnaces accept any smeltable (incl. food) regardless of book ownership
    expect(book.canSmelt(14, beef())).toBe(true)
    expect(book.canSmelt(11, ironOre())).toBe(false)
  })

  test("falls back to tag heuristics before the book has station recipes", () => {
    const tags = new ItemTags()
    const book = new RecipeBook(new FakeHost(), tags)

    expect(tags.canSmeltAt("furnace", item("oak_log"))).toBe(true)
    expect(tags.canSmeltAt("smoker", item("potato"))).toBe(true)
    expect(tags.canSmeltAt("smoker", item("oak_log"))).toBe(false)
    expect(tags.canSmeltAt("blast_furnace", ironOre())).toBe(true)
    expect(tags.canSmeltAt("blast_furnace", item("diamond"))).toBe(false)

    expect(book.canSmelt(14, item("oak_log"))).toBe(true)
    expect(book.canSmelt(22, item("potato"))).toBe(true)
    expect(book.canSmelt(22, item("oak_log"))).toBe(false)
    expect(book.canSmelt(10, ironOre())).toBe(true)
  })
})

describe("brewing validation", () => {
  const wart = () => item("nether_wart")
  const potion = () => item("potion")

  test("unknown when the caller has no recipe data", () => {
    expect(validateBrewing(potion(), wart())).toEqual({ ok: true, status: "unknown" })
  })

  test("accepts matching and rejects non-matching recipes", () => {
    const recipes = [{ input: potion(), ingredient: wart(), output: potion() }]
    expect(validateBrewing(potion(), wart(), recipes)).toEqual({ ok: true, status: "ok" })
    expect(validateBrewing(item("splash_potion"), wart(), recipes)).toEqual({ ok: false, status: "invalid" })
    expect(validateBrewing(potion(), item("sugar"), recipes)).toEqual({ ok: false, status: "invalid" })
  })
})

describe("recipe actions", () => {
  test("place sends the recipe id, shift flag and container", () => {
    const host = new FakeHost()
    host.openContainer = { containerId: 4 }
    const book = new RecipeBook(host)
    book.place(7, true)
    expect(host.sent[0]).toEqual({
      name: "place_recipe",
      value: { containerId: 4, recipe: 7, shiftDown: true },
    })
  })

  test("one-shot place defaults to the player window", () => {
    const host = new FakeHost()
    placeRecipe(host, 9)
    expect(host.sent[0]).toEqual({
      name: "place_recipe",
      value: { containerId: 0, recipe: 9, shiftDown: false },
    })
  })

  test("markSeen sends the recipe name", () => {
    const host = new FakeHost()
    new RecipeBook(host).markSeen(9)
    expect(host.sent[0]).toEqual({ name: "recipe_book_seen_recipe", value: { recipe: 9 } })
  })

  test("one-shot settings toggle sends without local state", () => {
    const host = new FakeHost()
    setRecipeBookSettings(host, RecipeBookType.Smoker, true, true)
    expect(host.sent[0]).toEqual({
      name: "recipe_book_change_settings",
      value: { bookType: RecipeBookType.Smoker, open: true, filtering: true },
    })
  })

  test("uses the right packet objects", () => {
    expect(PlayServerboundPlaceRecipePacket.name).toBe("place_recipe")
    expect(PlayServerboundRecipeBookChangeSettingsPacket.name).toBe("recipe_book_change_settings")
    expect(PlayServerboundRecipeBookSeenRecipePacket.name).toBe("recipe_book_seen_recipe")
  })
})
