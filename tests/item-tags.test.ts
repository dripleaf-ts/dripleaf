import { describe, expect, test } from "bun:test"
import { createBot } from "dripleaf"
import { PlayClientboundUpdateTagsPacket, Writer, type ItemStack } from "../packages/protocol/src"
import { Items } from "@dripleaf/registry"
import { type SendablePacket } from "../packages/protocol/src/packets"
import { ClickMode, clickValue, type ContainerHost, type ContainerInventory } from "../packages/bot/src/containers"
import { ItemTags, applyUpdateTags, defaultItemTags } from "../packages/bot/src/item-tags"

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

const id = (name: string): number => {
  const found = Items.byName[name]?.id
  if (found === undefined) throw new Error(`no item ${name}`)
  return found
}

const stack = (name: string, count = 1): ItemStack => ({
  id: id(name),
  count,
  patch: { added: new Map(), removed: new Set() },
})

const tagsPacket = (id: string, tags: { name: string; elements: number[] }[]) => ({
  tags: [{ id, tags }],
})

const itemTags = (...tags: { name: string; elements: number[] }[]) => tagsPacket("minecraft:item", tags)

describe("item tags", () => {
  test("applies item tag entries and indexes both directions", () => {
    const tags = new ItemTags()
    applyUpdateTags(
      itemTags(
        { name: "minecraft:planks", elements: [id("oak_planks"), id("spruce_planks")] },
        { name: "minecraft:logs", elements: [id("oak_log")] },
      ),
      tags,
    )

    expect(tags.has("planks", id("oak_planks"))).toBe(true)
    expect(tags.has("minecraft:planks", id("spruce_planks"))).toBe(true)
    expect(tags.has("minecraft:planks", id("oak_log"))).toBe(false)
    expect(tags.items("minecraft:planks")).toEqual([id("oak_planks"), id("spruce_planks")])
    expect(tags.tagsFor(id("oak_log"))).toEqual(["minecraft:logs"])
    expect(tags.items("missing")).toEqual([])
  })

  test("a new item entry replaces the old tags", () => {
    const tags = new ItemTags()
    tags.applyUpdateTags(itemTags({ name: "minecraft:planks", elements: [id("oak_planks")] }))
    tags.applyUpdateTags(itemTags({ name: "minecraft:logs", elements: [id("oak_log")] }))

    expect(tags.has("minecraft:planks", id("oak_planks"))).toBe(false)
    expect(tags.has("minecraft:logs", id("oak_log"))).toBe(true)
  })

  test("ignores non-item registries", () => {
    const tags = new ItemTags()
    tags.applyUpdateTags(itemTags({ name: "minecraft:planks", elements: [id("oak_planks")] }))
    tags.applyUpdateTags(tagsPacket("minecraft:block", [{ name: "minecraft:mineable/pickaxe", elements: [1] }]))

    expect(tags.has("minecraft:planks", id("oak_planks"))).toBe(true)
    expect(tags.has("minecraft:mineable/pickaxe", 1)).toBe(false)
  })

  test("falls back to item names before the server sends tags", () => {
    const tags = new ItemTags()
    expect(tags.isFuel(id("coal"))).toBe(true)
    expect(tags.isFuel(id("oak_log"))).toBe(true)
    expect(tags.isFuel(id("oak_planks"))).toBe(true)
    expect(tags.isFuel(id("stone"))).toBe(false)
    expect(tags.isFuel(id("crimson_stem"))).toBe(false)
    expect(tags.isSmeltable(id("crimson_stem"))).toBe(false)
    expect(tags.isSmeltable(id("iron_ore"))).toBe(true)
    expect(tags.isSmeltable(id("oak_planks"))).toBe(false)
    expect(tags.isLog(id("stripped_dark_oak_wood"))).toBe(true)
    expect(tags.isPlanks(id("bamboo_planks"))).toBe(true)
    expect(tags.isPotion(id("splash_potion"))).toBe(true)
    expect(tags.isBrewingFuel(id("blaze_powder"))).toBe(true)
    expect(tags.isBrewingIngredient(id("nether_wart"))).toBe(true)
    expect(tags.isBrewingIngredient(id("dirt"))).toBe(false)
    expect(tags.isSmithingTemplate(id("netherite_upgrade_smithing_template"))).toBe(true)
  })

  test("fuel fallback covers wooden tools and kindling", () => {
    const tags = new ItemTags()
    expect(tags.isFuel(id("wooden_pickaxe"))).toBe(true)
    expect(tags.isFuel(id("bowl"))).toBe(true)
    expect(tags.isFuel(id("dead_bush"))).toBe(true)
    expect(tags.isFuel(id("diamond_pickaxe"))).toBe(false)
  })

  test("station fallback only accepts smoker food and blast ores/metal", () => {
    const tags = new ItemTags()
    expect(tags.canSmeltAt("furnace", id("oak_log"))).toBe(true)
    expect(tags.canSmeltAt("smoker", id("potato"))).toBe(true)
    expect(tags.canSmeltAt("smoker", id("oak_log"))).toBe(false)
    expect(tags.canSmeltAt("blast_furnace", id("iron_ore"))).toBe(true)
    expect(tags.canSmeltAt("blast_furnace", id("iron_pickaxe"))).toBe(true)
    expect(tags.canSmeltAt("blast_furnace", id("potato"))).toBe(false)
  })

  test("uses named tags when they are present", () => {
    const tags = new ItemTags()
    tags.applyUpdateTags(
      itemTags(
        { name: "minecraft:coals", elements: [id("stone")] },
        { name: "minecraft:smeltables", elements: [id("dirt")] },
        { name: "minecraft:enchantable/durability", elements: [id("diamond_sword")] },
        { name: "minecraft:trim_materials", elements: [id("amethyst_shard")] },
      ),
    )

    expect(tags.isFuel(id("stone"))).toBe(true)
    expect(tags.isSmeltable(id("dirt"))).toBe(true)
    expect(tags.isDurable(id("diamond_sword"))).toBe(true)
    expect(tags.isTrimMaterial(id("amethyst_shard"))).toBe(true)
  })

  test("tags and tag-aware container helpers use each Bot's own server data", () => {
    const first = createBot({ host: "localhost" })
    const second = createBot({ host: "localhost" })
    first.state = "play"
    const packet = new PlayClientboundUpdateTagsPacket(itemTags({ name: "minecraft:coals", elements: [id("diamond")] }))
    first.connection.receiveFrame(new Writer().writeVarInt(packet.id).writeBytes(packet.toBuffer()).finish())

    expect(first.itemTags.isFuel(id("diamond"))).toBe(true)
    expect(second.itemTags.isFuel(id("diamond"))).toBe(false)
    expect(defaultItemTags.isFuel(id("diamond"))).toBe(true)

    for (const bot of [first, second]) {
      bot.openContainer = { containerId: 3, menuType: 14, title: "Furnace" }
      const window = Array<ItemStack | null>(39).fill(null)
      window[3] = stack("diamond", 4)
      bot.inventory.windows.set(3, window)
    }

    expect(clickValue(first, 3, ClickMode.Shift).changedSlots[0]?.slot).toBe(1)
    expect(clickValue(second, 3, ClickMode.Shift).changedSlots.some(({ slot }) => slot === 1)).toBe(false)
  })

  test("the shared store can be fed directly", () => {
    applyUpdateTags(itemTags({ name: "minecraft:planks", elements: [id("oak_planks")] }))
    expect(defaultItemTags.has("minecraft:planks", id("oak_planks"))).toBe(true)
    defaultItemTags.clear()
  })
})

describe("tag-aware container routing", () => {
  const windowOf = (host: FakeHost, containerId: number, size: number) => {
    host.inventory.windows.set(containerId, Array(size).fill(null))
    return host.inventory.windows.get(containerId)!
  }

  test("furnace sends fuel to the fuel slot and smeltables to the input", () => {
    const tags = new ItemTags()
    const host = new FakeHost()
    const window = windowOf(host, 3, 3 + 36)

    window[3] = stack("coal", 4)
    const fuel = clickValue(host, 3, ClickMode.Shift, { menuType: 14, itemTags: tags }, 3)
    expect(fuel.changedSlots).toEqual([
      { slot: 1, item: expect.objectContaining({ id: id("coal"), count: 4 }) },
      { slot: 3, item: null },
    ])

    window[3] = stack("iron_ore", 2)
    const input = clickValue(host, 3, ClickMode.Shift, { menuType: 14, itemTags: tags }, 3)
    expect(input.changedSlots).toEqual([
      { slot: 0, item: expect.objectContaining({ id: id("iron_ore"), count: 2 }) },
      { slot: 3, item: null },
    ])
  })

  test("a smeltable log goes to the input instead of the fuel slot", () => {
    const host = new FakeHost()
    const window = windowOf(host, 3, 3 + 36)
    window[3] = stack("oak_log", 3)

    const value = clickValue(host, 3, ClickMode.Shift, { menuType: 14, itemTags: new ItemTags() }, 3)
    expect(value.changedSlots).toEqual([
      { slot: 0, item: expect.objectContaining({ id: id("oak_log"), count: 3 }) },
      { slot: 3, item: null },
    ])
  })

  test("blast furnace and smoker use the same fuel and input split", () => {
    for (const menuType of [10, 22]) {
      const host = new FakeHost()
      const window = windowOf(host, 4, 3 + 36)
      window[3] = stack("charcoal", 1)
      const value = clickValue(host, 3, ClickMode.Shift, { menuType, itemTags: new ItemTags() }, 4)
      expect(value.changedSlots[0]).toEqual({ slot: 1, item: expect.objectContaining({ id: id("charcoal") }) })
    }
  })

  test("brewing routes bottles, ingredient and fuel to their slots", () => {
    const tags = new ItemTags()
    const host = new FakeHost()
    const window = windowOf(host, 5, 5 + 36)

    window[5] = stack("glass_bottle", 2)
    const bottle = clickValue(host, 5, ClickMode.Shift, { menuType: 11, itemTags: tags }, 5)
    expect(bottle.changedSlots[0]).toEqual({
      slot: 0,
      item: expect.objectContaining({ id: id("glass_bottle"), count: 2 }),
    })

    window[5] = stack("blaze_powder", 1)
    const fuel = clickValue(host, 5, ClickMode.Shift, { menuType: 11, itemTags: tags }, 5)
    expect(fuel.changedSlots[0]).toEqual({ slot: 4, item: expect.objectContaining({ id: id("blaze_powder") }) })

    window[5] = stack("nether_wart", 3)
    const ingredient = clickValue(host, 5, ClickMode.Shift, { menuType: 11, itemTags: tags }, 5)
    expect(ingredient.changedSlots[0]).toEqual({
      slot: 3,
      item: expect.objectContaining({ id: id("nether_wart"), count: 3 }),
    })
  })

  test("anvil puts durable items left and materials right", () => {
    const tags = new ItemTags()
    tags.applyUpdateTags(itemTags({ name: "minecraft:enchantable/durability", elements: [id("diamond_sword")] }))
    const host = new FakeHost()
    const window = windowOf(host, 6, 3 + 36)

    window[3] = stack("diamond_sword", 1)
    const left = clickValue(host, 3, ClickMode.Shift, { menuType: 8, itemTags: tags }, 6)
    expect(left.changedSlots[0]).toEqual({ slot: 0, item: expect.objectContaining({ id: id("diamond_sword") }) })

    window[3] = stack("iron_ingot", 2)
    const right = clickValue(host, 3, ClickMode.Shift, { menuType: 8, itemTags: tags }, 6)
    expect(right.changedSlots[0]).toEqual({
      slot: 1,
      item: expect.objectContaining({ id: id("iron_ingot"), count: 2 }),
    })
  })

  test("smithing routes template, base and trim material", () => {
    const tags = new ItemTags()
    tags.applyUpdateTags(
      itemTags(
        { name: "minecraft:enchantable/durability", elements: [id("diamond_chestplate")] },
        { name: "minecraft:trim_materials", elements: [id("netherite_ingot")] },
      ),
    )
    const host = new FakeHost()
    const window = windowOf(host, 7, 4 + 36)

    window[4] = stack("netherite_upgrade_smithing_template", 1)
    const template = clickValue(host, 4, ClickMode.Shift, { menuType: 21, itemTags: tags }, 7)
    expect(template.changedSlots[0]).toEqual({
      slot: 0,
      item: expect.objectContaining({ id: id("netherite_upgrade_smithing_template") }),
    })

    window[4] = stack("diamond_chestplate", 1)
    const base = clickValue(host, 4, ClickMode.Shift, { menuType: 21, itemTags: tags }, 7)
    expect(base.changedSlots[0]).toEqual({ slot: 1, item: expect.objectContaining({ id: id("diamond_chestplate") }) })

    window[4] = stack("netherite_ingot", 1)
    const addition = clickValue(host, 4, ClickMode.Shift, { menuType: 21, itemTags: tags }, 7)
    expect(addition.changedSlots[0]).toEqual({ slot: 2, item: expect.objectContaining({ id: id("netherite_ingot") }) })
  })

  test("unknown furnace items keep the slot-order fallback", () => {
    const host = new FakeHost()
    const window = windowOf(host, 3, 3 + 36)
    window[3] = stack("diamond", 2)
    const value = clickValue(host, 3, ClickMode.Shift, { menuType: 14, itemTags: new ItemTags() }, 3)
    expect(value.changedSlots[0]).toEqual({ slot: 0, item: expect.objectContaining({ id: id("diamond") }) })
  })
})
