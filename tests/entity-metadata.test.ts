import { describe, expect, test } from "bun:test"
import { type MetadataEntry } from "@dripleaf/protocol"
import { EntityTypes } from "@dripleaf/registry"
import { EntityMetadata } from "../packages/bot/src/entity-metadata"
import { MetadataLayouts } from "@dripleaf/registry"

const entry = (index: number, value: unknown): MetadataEntry => ({ index, type: 0, value })
const idOf = (name: string) => EntityTypes.byName[name]!.id

describe("EntityMetadata", () => {
  test("player fields, inherited flags and camelCase lookup", () => {
    const meta = new EntityMetadata(idOf("player"), [
      entry(0, 0b1000_1001),
      entry(1, 300),
      entry(2, { text: "khao" }),
      entry(6, 2),
      entry(9, 20),
      entry(17, 2.5),
    ])

    expect(meta.health).toBe(20)
    expect(meta.airSupply).toBe(300)
    expect(meta.pose).toBe(2)
    expect(meta.customName).toEqual({ text: "khao" })
    expect(meta.get("custom_name")).toEqual({ text: "khao" })
    expect(meta.get("customName")).toEqual({ text: "khao" })
    expect(meta.get("absorption")).toBe(2.5)
    expect(meta.get("on_fire")).toBe(true)
    expect(meta.get("sprinting")).toBe(true)
    expect(meta.get("fall_flying")).toBe(true)
    expect(meta.get("invisible")).toBe(false)
    expect(meta.flags).toMatchObject({ on_fire: true, sprinting: true, invisible: false })
    expect(meta.raw(9)).toBe(20)
    expect(meta.all().size).toBe(6)
  })

  test("zombie inherits living fields and adds its own", () => {
    const meta = new EntityMetadata(idOf("zombie"), [entry(2, { text: "brains" }), entry(9, 18.5), entry(16, true)])

    expect(meta.health).toBe(18.5)
    expect(meta.customName).toEqual({ text: "brains" })
    expect(meta.get("baby")).toBe(true)

    expect(meta.flags).toBeUndefined()
    expect(meta.get("on_fire")).toBeUndefined()
  })

  test("item entities stop at the abstract fields", () => {
    const stack = { item: "minecraft:stone", count: 2 }
    const meta = new EntityMetadata(idOf("item"), [entry(8, stack), entry(1, 300)])

    expect(meta.get("item")).toEqual(stack)
    expect(meta.airSupply).toBe(300)
    expect(meta.health).toBeUndefined()
    expect(meta.get("zombie_baby")).toBeUndefined()
  })

  test("unknown entity types fall back to the base layout", () => {
    const meta = new EntityMetadata("not_a_real_entity", [entry(1, 120), entry(2, { text: "mystery" })])

    expect(meta.get("custom_name")).toEqual({ text: "mystery" })
    expect(meta.airSupply).toBe(120)
    expect(meta.get("health")).toBeUndefined()

    const byId = new EntityMetadata(9999, [entry(3, true)])
    expect(byId.get("custom_name_visible")).toBe(true)
  })

  test("missing fields stay undefined and updates merge", () => {
    const meta = new EntityMetadata(idOf("player"))
    expect(meta.health).toBeUndefined()
    expect(meta.airSupply).toBeUndefined()
    expect(meta.pose).toBeUndefined()
    expect(meta.customName).toBeUndefined()
    expect(meta.flags).toBeUndefined()
    expect(meta.raw(9)).toBeUndefined()
    expect(meta.get("nope")).toBeUndefined()
    expect(meta.all().size).toBe(0)

    meta.apply([entry(9, 12)])
    expect(meta.health).toBe(12)
  })

  test("every 26.3 entity type has the base layout", () => {
    expect(EntityTypes.length).toBe(161)
    for (const { name } of EntityTypes.all) {
      const layout = MetadataLayouts.byName[name] ?? MetadataLayouts.base
      const names = Object.values(layout)
        .flat()
        .map(([field]) => field)
      expect(names, name).toContain("air_supply")
      expect(names, name).toContain("custom_name")
    }
  })
})
