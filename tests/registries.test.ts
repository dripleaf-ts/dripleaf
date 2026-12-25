import { describe, expect, test } from "bun:test"
import { REGISTRY, RegistryData } from "../packages/protocol/src/registries"
import type { NbtValue } from "@dripleaf/nbt"
import { Client } from "../packages/client/src/client"

const compound = (value: Record<string, NbtValue>): NbtValue => ({ type: "compound", value })
const str = (value: string): NbtValue => ({ type: "string", value })
const int = (value: number): NbtValue => ({ type: "int", value })
const float = (value: number): NbtValue => ({ type: "float", value })
const byte = (value: number): NbtValue => ({ type: "byte", value })
const list = (value: NbtValue[]): NbtValue => ({ type: "list", elementType: 8, value })

const overworld = compound({
  piglin_safe: byte(0),
  natural: byte(1),
  ambient_light: float(0),
  infiniburn: str("#minecraft:infiniburn_overworld"),
  respawn_anchor_works: byte(0),
  has_skylight: byte(1),
  bed_works: byte(1),
  effects: str("minecraft:overworld"),
  has_raids: byte(1),
  min_y: int(-64),
  height: int(384),
  logical_height: int(384),
  coordinate_scale: int(1),
  ultrawarm: byte(0),
  has_ceiling: byte(0),
  monster_spawn_block_light_limit: int(0),
  monster_spawn_light_level: compound({
    type: str("minecraft:uniform"),
    value: compound({ min_inclusive: int(0), max_inclusive: int(7) }),
  }),
})

const nether = compound({
  piglin_safe: byte(1),
  natural: byte(0),
  ambient_light: float(0.1),
  respawn_anchor_works: byte(1),
  has_skylight: byte(0),
  bed_works: byte(0),
  effects: str("minecraft:the_nether"),
  has_raids: byte(0),
  min_y: int(0),
  height: int(256),
  logical_height: int(128),
  coordinate_scale: int(8),
  ultrawarm: byte(1),
  has_ceiling: byte(1),
  fixed_time: int(18000),
})

const plains = compound({
  temperature: float(0.8),
  downfall: float(0.4),
  has_precipitation: byte(1),
  effects: compound({
    sky_color: int(7907327),
    water_color: int(4159204),
    water_fog_color: int(329011),
    fog_color: int(12638463),
    grass_color: int(9551193),
    music: compound({ sound: str("minecraft:music.overworld.meadow"), min_delay: int(12000), max_delay: int(24000) }),
  }),
})

const chatType = (key: string, parameters: string[]) =>
  compound({
    chat: compound({
      translation_key: str(key),
      parameters: list(parameters.map(str)),
      style: compound({ color: str("yellow") }),
    }),
    narration: compound({
      translation_key: str(`chat.type.text.narrate`),
      parameters: list([str("sender"), str("content")]),
      style: compound({}),
    }),
  })

describe("RegistryData dimension types", () => {
  test("resolves by index and resource location", () => {
    const data = new RegistryData()
    data.apply({
      id: REGISTRY.dimensionType,
      entries: [
        { key: "minecraft:overworld", value: overworld },
        { key: "minecraft:the_nether", value: nether },
      ],
    })

    const type = data.dimensionType(0)!
    expect(type.minY).toBe(-64)
    expect(type.height).toBe(384)
    expect(type.logicalHeight).toBe(384)
    expect(type.effects).toBe("minecraft:overworld")
    expect(type.hasSkylight).toBe(true)
    expect(type.coordinateScale).toBe(1)
    expect(type.monsterSpawnLightLevel).toEqual({
      type: "minecraft:uniform",
      value: { min_inclusive: 0, max_inclusive: 7 },
    })

    expect(data.byId(REGISTRY.dimensionType, 1)?.key).toBe("minecraft:the_nether")
    expect(data.dimensionType("minecraft:the_nether")?.minY).toBe(0)
    expect(data.dimensionType("the_nether")?.fixedTime).toBe(18000)
    expect(data.dimensionType(2)).toBeUndefined()
  })

  test("falls back to nothing when the registry is absent", () => {
    const data = new RegistryData()
    data.apply({ id: REGISTRY.biome, entries: [{ key: "minecraft:plains", value: plains }] })
    expect(data.dimensionType(0)).toBeUndefined()
    expect(data.byId(REGISTRY.dimensionType, 0)).toBeUndefined()
  })
})

describe("RegistryData biomes", () => {
  test("parses name, temperature and effects", () => {
    const data = new RegistryData()
    data.apply({ id: REGISTRY.biome, entries: [{ key: "minecraft:plains", value: plains }] })

    const biome = data.biome(0)!
    expect(biome.id).toBe("minecraft:plains")
    expect(biome.name).toBe("plains")
    expect(biome.temperature).toBe(0.8)
    expect(biome.hasPrecipitation).toBe(true)
    expect(biome.effects?.skyColor).toBe(7907327)
    expect(biome.effects?.waterFogColor).toBe(329011)
    expect(biome.effects?.music).toEqual({
      sound: "minecraft:music.overworld.meadow",
      min_delay: 12000,
      max_delay: 24000,
    })
    expect(data.biome("minecraft:plains")?.index).toBe(0)
    expect(data.biome(5)).toBeUndefined()
  })
})

describe("RegistryData chat types", () => {
  test("uses wire holder ids (index + 1)", () => {
    const data = new RegistryData()
    data.apply({
      id: REGISTRY.chatType,
      entries: [
        { key: "minecraft:chat", value: chatType("chat.type.text", ["sender", "content"]) },
        { key: "minecraft:say_command", value: chatType("chat.type.announcement", ["sender", "content"]) },
      ],
    })

    expect(data.chatType(0)).toBeUndefined()
    expect(data.chatType(1)?.id).toBe("minecraft:chat")
    expect(data.chatType(2)?.id).toBe("minecraft:say_command")
    expect(data.chatType(3)).toBeUndefined()
    expect(data.chatTypeAt(0)?.chat.parameters).toEqual(["sender", "content"])
    expect(data.chatTypeAt(0)?.chat.style?.type).toBe("compound")
  })
})

describe("RegistryData tags", () => {
  test("stores tag groups per registry and replaces on reapply", () => {
    const data = new RegistryData()
    data.apply({
      id: REGISTRY.dimensionType,
      entries: [
        { key: "minecraft:overworld", value: overworld },
        { key: "minecraft:the_nether", value: nether },
      ],
    })
    data.applyTags({
      tags: [
        {
          id: REGISTRY.dimensionType,
          tags: [
            { name: "minecraft:is_overworld", elements: [0] },
            { name: "minecraft:infiniburn", elements: [0] },
          ],
        },
      ],
    })

    expect(data.tag(REGISTRY.dimensionType, "minecraft:is_overworld")?.elements).toEqual([0])
    expect(data.tag("dimension_type", "is_overworld")?.elements).toEqual([0])
    expect(data.hasTag(REGISTRY.dimensionType, "minecraft:is_overworld", 0)).toBe(true)
    expect(data.hasTag(REGISTRY.dimensionType, "minecraft:is_overworld", 1)).toBe(false)
    expect(data.tagEntries(REGISTRY.dimensionType, "minecraft:is_overworld").map((entry) => entry.key)).toEqual([
      "minecraft:overworld",
    ])

    data.applyTags({ tags: [{ id: REGISTRY.dimensionType, tags: [{ name: "minecraft:infiniburn", elements: [1] }] }] })
    expect(data.tag(REGISTRY.dimensionType, "minecraft:is_overworld")).toBeUndefined()
    expect(data.tag(REGISTRY.dimensionType, "minecraft:infiniburn")?.elements).toEqual([1])
  })

  test("keeps applied and returned entries isolated from registry state", () => {
    const data = new RegistryData()
    const bytes = Buffer.from([1])
    const nested = compound({ name: str("before"), bytes: { type: "byteArray", value: bytes } }) as Extract<
      NbtValue,
      { type: "compound" }
    >
    const value = compound({ nested })
    const entries = [{ key: "minecraft:sample", value }]
    data.apply({ id: "minecraft:test", entries })

    nested.value.name = str("changed input")
    bytes[0] = 2
    const returned = data.entries("test")!
    const returnedNested = (returned[0]!.value as Extract<NbtValue, { type: "compound" }>).value.nested as Extract<
      NbtValue,
      { type: "compound" }
    >
    returnedNested.value.name = str("changed output")
    if (returnedNested.value.bytes.type === "byteArray") returnedNested.value.bytes.value[0] = 3
    const storedNested = (data.byId("test", 0)!.value as Extract<NbtValue, { type: "compound" }>).value
      .nested as Extract<NbtValue, { type: "compound" }>
    expect(storedNested.value.name).toEqual(str("before"))
    expect(storedNested.value.bytes).toEqual({ type: "byteArray", value: Uint8Array.of(1) })
  })

  test("reapplying registry entries invalidates parsed caches", () => {
    const data = new RegistryData()
    data.apply({ id: REGISTRY.dimensionType, entries: [{ key: "minecraft:overworld", value: overworld }] })
    const dimension = data.dimensionType(0)!
    dimension.height = 1
    if (dimension.raw?.type === "compound") dimension.raw.value.height = int(1)
    expect(data.dimensionType(0)?.height).toBe(384)
    expect(data.dimensionType(0)?.raw).toEqual(overworld)
    data.apply({
      id: REGISTRY.dimensionType,
      entries: [
        {
          key: "minecraft:overworld",
          value: compound({ ...(overworld as Extract<NbtValue, { type: "compound" }>).value, height: int(256) }),
        },
      ],
    })
    expect(data.dimensionType(0)?.height).toBe(256)
  })
})

describe("RegistryData other registries", () => {
  test("parses enchantments and damage types", () => {
    const data = new RegistryData()
    data.apply({
      id: REGISTRY.enchantment,
      entries: [
        {
          key: "minecraft:sharpness",
          value: compound({
            description: compound({ translate: str("enchantment.minecraft.sharpness") }),
            weight: int(10),
            max_level: int(5),
            anvil_cost: int(1),
            slots: list([str("mainhand"), str("armor")]),
            supported_items: compound({ tag: str("minecraft:enchantable/sharp_weapon") }),
          }),
        },
      ],
    })
    data.apply({
      id: REGISTRY.damageType,
      entries: [
        {
          key: "minecraft:fall",
          value: compound({
            message_id: str("fall"),
            scaling: str("when_caused_by_living_non_player"),
            exhaustion: float(0),
          }),
        },
      ],
    })

    expect(data.enchantment(0)?.maxLevel).toBe(5)
    expect(data.enchantment(0)?.slots).toEqual(["mainhand", "armor"])
    expect(data.enchantment("sharpness")?.weight).toBe(10)
    expect(data.damageType(0)?.messageId).toBe("fall")
    expect(data.damageType("minecraft:fall")?.scaling).toBe("when_caused_by_living_non_player")
    expect(data.damageType(1)).toBeUndefined()
  })
})

describe("Client registry integration", () => {
  test("shares RegistryData with the raw registries accessor", () => {
    const client = new Client({ host: "localhost" })
    client.registryData.apply({
      id: REGISTRY.dimensionType,
      entries: [{ key: "minecraft:overworld", value: overworld }],
    })
    client.registryData.applyTags({
      tags: [{ id: REGISTRY.dimensionType, tags: [{ name: "minecraft:is_overworld", elements: [0] }] }],
    })

    expect(client.registryData.entries(REGISTRY.dimensionType)?.length).toBe(1)
    expect(client.registryData.dimensionType(0)?.height).toBe(384)
    expect(client.registryData.tags.get(REGISTRY.dimensionType)?.get("minecraft:is_overworld")?.elements).toEqual([0])
    expect(client.dimension).toEqual({ name: "minecraft:overworld", minY: -64, height: 384 })
  })
})
