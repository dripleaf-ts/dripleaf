import { describe, expect, test } from "bun:test"
import {
  Attributes,
  Biomes,
  Blocks,
  BlockStates,
  EntityTypes,
  Items,
  Menus,
  MobEffects,
  Particles,
} from "@dripleaf/registry"

describe("block state properties", () => {
  test("stone has no properties", () => {
    expect(BlockStates.byId[1]?.name).toBe("stone")
    expect(BlockStates.byId[1]?.properties).toEqual({})
  })

  test("grass_block decodes snowy", () => {
    expect(BlockStates.byId[8]?.properties).toEqual({ snowy: "true" })
    expect(BlockStates.byId[9]?.properties).toEqual({ snowy: "false" })
    expect(BlockStates.byId[9]?.properties.snowy).toBe("false")
  })

  test("oak_stairs decodes all four properties", () => {
    expect(BlockStates.byId[5463]?.name).toBe("oak_stairs")
    expect(BlockStates.byId[5463]?.properties).toEqual({
      facing: "north",
      half: "top",
      shape: "straight",
      waterlogged: "true",
    })
    expect(BlockStates.byId[5464]?.properties).toEqual({
      facing: "north",
      half: "top",
      shape: "straight",
      waterlogged: "false",
    })
  })

  test("oak_slab mixed-radix order matches vanilla", () => {
    expect(BlockStates.byId[15180]?.name).toBe("oak_slab")
    expect(BlockStates.byId[15180]?.properties).toEqual({ type: "bottom", waterlogged: "false" })
    expect(BlockStates.byId[15180]?.properties.type).toBe("bottom")
    expect(BlockStates.byId[15180]?.properties.nope).toBeUndefined()
  })

  test("unknown state falls back", () => {
    expect(BlockStates.byId[999_999]).toBeUndefined()
    expect(BlockStates.byId[-1]).toBeUndefined()
  })

  test("every state id resolves to a block name", () => {
    expect(BlockStates.count).toBe(35_723)
    let missing = 0
    for (let id = 0; id < BlockStates.count; id++) {
      if (!BlockStates.byId[id]) missing++
    }
    expect(missing).toBe(0)
  })
})

describe("registry names", () => {
  test("item and block names", () => {
    expect(Items.byId[0]?.name).toBe("air")
    expect(Items.byId[1]?.name).toBe("stone")
    expect(Items.byName["minecraft:stone"]).toBe(Items.byName.stone)
    expect(Items.byName["minecraft:stone"]?.id).toBe(1)
    expect(Blocks.byStateId[1]?.name).toBe("stone")
    expect(Blocks.byStateId[999_999]).toBeUndefined()
    expect(BlockStates.byId[15180]).toBe(BlockStates.byId[15180])
    expect(BlockStates.byId[15180]?.properties["nope"]).toBeUndefined()
  })

  test("entity types", () => {
    expect(EntityTypes.length).toBe(161)
    expect(EntityTypes.byId[0]?.name).toBe("acacia_boat")
    expect(EntityTypes.byId[2]?.name).toBe("allay")
    expect(EntityTypes.byId[160]?.name).toBe("fishing_bobber")
  })

  test("biomes use datapack order", () => {
    expect(Biomes.length).toBe(67)
    expect(Biomes.byId[0]?.name).toBe("badlands")
    expect(Biomes.byId[41]?.name).toBe("plains")
    expect(Biomes.byId[66]?.name).toBe("wooded_badlands")
  })

  test("attributes, effects, menus, particles", () => {
    expect(Attributes.length).toBe(40)
    expect(Attributes.byId[1]?.name).toBe("armor")
    expect(MobEffects.length).toBe(40)
    expect(MobEffects.byId[0]?.name).toBe("speed")
    expect(Menus.length).toBe(25)
    expect(Menus.byId[8]?.name).toBe("anvil")
    expect(Particles.length).toBe(128)
    expect(Particles.byId[0]?.name).toBe("angry_villager")
    expect(Particles.byId[127]?.name).toBe("sulfur_cube_goo")
  })
})
