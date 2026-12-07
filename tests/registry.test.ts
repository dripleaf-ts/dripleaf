import { describe, expect, test } from "bun:test"
import { BLOCK_STATE_COUNT, blockName, blockProperties, blockProperty, blockStateInfo } from "@dripleaf/registry"
import {
  ATTRIBUTE_NAMES,
  BIOME_NAMES,
  BLOCK_NAMES,
  ENTITY_TYPE_NAMES,
  ITEM_NAMES,
  MENU_NAMES,
  MOB_EFFECT_NAMES,
  PARTICLE_TYPE_NAMES,
  attributeName,
  biomeName,
  blockTypeName,
  entityTypeName,
  menuName,
  mobEffectName,
  particleTypeName,
} from "@dripleaf/registry"

describe("block state properties", () => {
  test("stone has no properties", () => {
    expect(blockName(1)).toBe("stone")
    expect(blockProperties(1)).toEqual({})
    expect(blockStateInfo(1)).toEqual({ name: "stone", properties: {} })
  })

  test("grass_block decodes snowy", () => {
    expect(blockProperties(8)).toEqual({ snowy: "true" })
    expect(blockProperties(9)).toEqual({ snowy: "false" })
    expect(blockProperty(9, "snowy")).toBe("false")
  })

  test("oak_stairs decodes all four properties", () => {
    expect(blockName(5463)).toBe("oak_stairs")
    expect(blockProperties(5463)).toEqual({
      facing: "north",
      half: "top",
      shape: "straight",
      waterlogged: "true",
    })
    expect(blockProperties(5464)).toEqual({
      facing: "north",
      half: "top",
      shape: "straight",
      waterlogged: "false",
    })
  })

  test("oak_slab mixed-radix order matches vanilla", () => {
    expect(blockStateInfo(15180)).toEqual({
      name: "oak_slab",
      properties: { type: "bottom", waterlogged: "false" },
    })
    expect(blockProperty(15180, "type")).toBe("bottom")
    expect(blockProperty(15180, "nope")).toBeUndefined()
  })

  test("unknown state falls back", () => {
    expect(blockName(999_999)).toBe("unknown")
    expect(blockProperties(999_999)).toEqual({})
    expect(blockProperty(999_999, "facing")).toBeUndefined()
    expect(blockStateInfo(-1)).toEqual({ name: "unknown", properties: {} })
  })

  test("every state id resolves to a block name", () => {
    expect(BLOCK_STATE_COUNT).toBe(35_723)
    let missing = 0
    for (let id = 0; id < BLOCK_STATE_COUNT; id++) {
      if (blockName(id) === "unknown") missing++
    }
    expect(missing).toBe(0)
  })
})

describe("registry names", () => {
  test("item and block names", () => {
    expect(ITEM_NAMES[0]).toBe("air")
    expect(ITEM_NAMES[1]).toBe("stone")
    expect(BLOCK_NAMES[1]).toBe("stone")
    expect(blockTypeName(1)).toBe("stone")
    expect(blockTypeName(999_999)).toBeUndefined()
  })

  test("entity types", () => {
    expect(ENTITY_TYPE_NAMES.length).toBe(161)
    expect(entityTypeName(0)).toBe("acacia_boat")
    expect(entityTypeName(2)).toBe("allay")
    expect(entityTypeName(160)).toBe("fishing_bobber")
  })

  test("biomes use datapack order", () => {
    expect(BIOME_NAMES.length).toBe(67)
    expect(biomeName(0)).toBe("badlands")
    expect(biomeName(41)).toBe("plains")
    expect(biomeName(66)).toBe("wooded_badlands")
  })

  test("attributes, effects, menus, particles", () => {
    expect(ATTRIBUTE_NAMES.length).toBe(40)
    expect(attributeName(1)).toBe("armor")
    expect(MOB_EFFECT_NAMES.length).toBe(40)
    expect(mobEffectName(0)).toBe("speed")
    expect(MENU_NAMES.length).toBe(25)
    expect(menuName(8)).toBe("anvil")
    expect(PARTICLE_TYPE_NAMES.length).toBe(128)
    expect(particleTypeName(0)).toBe("angry_villager")
    expect(particleTypeName(127)).toBe("sulfur_cube_goo")
  })
})
