import { describe, expect, test } from "bun:test"
import { Reader, Writer } from "@dripleaf/codec"
import type { NbtValue } from "@dripleaf/nbt"
import {
  UnsupportedComponentError,
  readDataComponentPatch,
  writeDataComponentPatch,
  type DataComponentPatch,
  type ItemStack,
} from "@dripleaf/components"
import { ComponentTypes } from "@dripleaf/registry"

const id = (name: string): number => {
  const value = ComponentTypes.byName(name)?.id
  if (value === undefined) throw new Error(`no component ${name}`)
  return value
}

function roundTrip(patch: DataComponentPatch): DataComponentPatch {
  const writer = new Writer()
  writeDataComponentPatch(writer, patch)
  return readDataComponentPatch(new Reader(writer.finish()))
}

function text(value: string): NbtValue {
  return { type: "compound", value: { text: { type: "string", value } } }
}

describe("component registry", () => {
  test("maps ids both ways", () => {
    expect(ComponentTypes.all).toHaveLength(122)
    expect(ComponentTypes.byId(0)?.name).toBe("custom_data")
    expect(ComponentTypes.byName("minecraft:custom_data")?.id).toBe(0)
    expect(ComponentTypes.byName("damage")?.id).toBe(3)
    expect(ComponentTypes.byId(9999)).toBeUndefined()
  })
})

describe("data component patches", () => {
  test("equippable sounds use sound event holders", () => {
    const wire = new Writer()
      .writeVarInt(1)
      .writeVarInt(0)
      .writeVarInt(id("equippable"))
      .writeVarInt(0)
      .writeVarInt(0)
      .writeString("minecraft:equip_custom")
      .writeBool(false)
      .writeBool(false)
      .writeBool(false)
      .writeBool(false)
      .writeBool(true)
      .writeBool(true)
      .writeBool(true)
      .writeBool(false)
      .writeBool(false)
      .writeVarInt(3)
      .finish()
    const patch = readDataComponentPatch(new Reader(wire))
    const value = patch.added.get(id("equippable")) as { equipSound: unknown; shearingSound: unknown }
    expect(value.equipSound).toEqual({ direct: { soundId: "minecraft:equip_custom", range: null } })
    expect(value.shearingSound).toEqual({ reference: 2 })
    const encoded = new Writer()
    writeDataComponentPatch(encoded, patch)
    expect(encoded.finish()).toEqual(wire)
  })

  test("consumable sound effects decode direct sound holders", () => {
    const wire = new Writer()
      .writeVarInt(1)
      .writeVarInt(0)
      .writeVarInt(id("consumable"))
      .writeF32(1)
      .writeVarInt(0)
      .writeVarInt(1)
      .writeBool(true)
      .writeVarInt(1)
      .writeVarInt(4)
      .writeVarInt(0)
      .writeString("minecraft:test_sound")
      .writeBool(true)
      .writeF32(12)
      .finish()
    const patch = readDataComponentPatch(new Reader(wire))
    expect(patch.added.get(id("consumable"))).toEqual({
      consumeSeconds: 1,
      animation: "none",
      sound: { reference: 0 },
      hasConsumeParticles: true,
      onConsumeEffects: [{ type: "play_sound", sound: { direct: { soundId: "minecraft:test_sound", range: 12 } } }],
    })
    const encoded = new Writer()
    writeDataComponentPatch(encoded, patch)
    expect(encoded.finish()).toEqual(wire)
  })

  test("potion effects use a mandatory list and hidden details inherit the effect id", () => {
    const wire = new Writer()
      .writeVarInt(1)
      .writeVarInt(0)
      .writeVarInt(id("potion_contents"))
      .writeBool(false)
      .writeBool(false)
      .writeVarInt(1)
      .writeVarInt(2)
      .writeVarInt(1)
      .writeVarInt(-1)
      .writeBool(false)
      .writeBool(true)
      .writeBool(true)
      .writeBool(true)
      .writeVarInt(0)
      .writeVarInt(100)
      .writeBool(false)
      .writeBool(true)
      .writeBool(true)
      .writeBool(false)
      .writeBool(false)
      .finish()
    const patch = readDataComponentPatch(new Reader(wire))
    expect(patch.added.get(id("potion_contents"))).toEqual({
      potion: null,
      customColor: null,
      customEffects: [
        {
          id: 2,
          amplifier: 1,
          duration: -1,
          ambient: false,
          showParticles: true,
          showIcon: true,
          hiddenEffect: {
            id: 2,
            amplifier: 0,
            duration: 100,
            ambient: false,
            showParticles: true,
            showIcon: true,
            hiddenEffect: null,
          },
        },
      ],
      customName: null,
    })
    const encoded = new Writer()
    writeDataComponentPatch(encoded, patch)
    expect(encoded.finish()).toEqual(wire)
  })

  test("round trips an empty patch", () => {
    const patch = roundTrip({ added: new Map(), removed: new Set() })
    expect(patch.added.size).toBe(0)
    expect(patch.removed.size).toBe(0)
  })

  test("round trips damage and max_damage", () => {
    const patch = roundTrip({
      added: new Map<number, unknown>([
        [id("damage"), 7],
        [id("max_damage"), 250],
      ]),
      removed: new Set([id("unbreakable")]),
    })
    expect(patch.added.get(id("damage"))).toBe(7)
    expect(patch.added.get(id("max_damage"))).toBe(250)
    expect(patch.removed.has(id("unbreakable"))).toBe(true)
  })

  test("round trips custom_name", () => {
    const name = text("Excalibur")
    const patch = roundTrip({
      added: new Map<number, unknown>([[id("custom_name"), name]]),
      removed: new Set(),
    })
    expect(patch.added.get(id("custom_name"))).toEqual(name)
  })

  test("round trips enchantments", () => {
    const levels = new Map([
      [0, 5],
      [14, 3],
    ])
    const patch = roundTrip({
      added: new Map<number, unknown>([[id("enchantments"), levels]]),
      removed: new Set(),
    })
    expect(patch.added.get(id("enchantments"))).toEqual(levels)
  })

  test("round trips a container of item stacks", () => {
    const inner: DataComponentPatch = {
      added: new Map<number, unknown>([[id("damage"), 2]]),
      removed: new Set(),
    }
    const stack: ItemStack = { id: 1, count: 3, patch: inner }
    const patch = roundTrip({
      added: new Map<number, unknown>([[id("container"), [stack, null]]]),
      removed: new Set(),
    })

    const items = patch.added.get(id("container")) as (ItemStack | null)[]
    expect(items).toHaveLength(2)
    expect(items[0]?.id).toBe(1)
    expect(items[0]?.count).toBe(3)
    expect(items[0]?.patch.added.get(id("damage"))).toBe(2)
    expect(items[1]).toBeNull()
  })

  test("round trips a named component payload", () => {
    const patch = roundTrip({
      added: new Map<number, unknown>([
        [id("item_model"), "minecraft:diamond_sword"],
        [id("rarity"), "epic"],
        [id("food"), { nutrition: 4, saturation: 2.5, canAlwaysEat: true }],
      ]),
      removed: new Set(),
    })
    expect(patch.added.get(id("item_model"))).toBe("minecraft:diamond_sword")
    expect(patch.added.get(id("rarity"))).toBe("epic")
    expect(patch.added.get(id("food"))).toEqual({
      nutrition: 4,
      saturation: 2.5,
      canAlwaysEat: true,
    })
  })

  test("round trips attribute modifiers and profile", () => {
    const patch = roundTrip({
      added: new Map<number, unknown>([
        [
          id("attribute_modifiers"),
          [
            {
              attribute: 0,
              id: "minecraft:test",
              amount: 1.5,
              operation: "add_value",
              slot: "mainhand",
              display: { type: "override", text: text("+1.5") },
            },
          ],
        ],
        [
          id("profile"),
          {
            profile: {
              type: "full",
              uuid: "069a79f4-44e9-4726-a5be-fca90e38aaf5",
              name: "Notch",
              properties: { textures: { value: "abc", signature: null } },
            },
            skin: { texture: null, cape: null, elytra: null, model: "slim" },
          },
        ],
      ]),
      removed: new Set(),
    })

    const modifiers = patch.added.get(id("attribute_modifiers")) as {
      amount: number
      operation: string
      display: { type: string }
    }[]
    expect(modifiers[0]?.amount).toBe(1.5)
    expect(modifiers[0]?.operation).toBe("add_value")
    expect(modifiers[0]?.display.type).toBe("override")

    const profile = patch.added.get(id("profile")) as {
      profile: { type: string; uuid: string; name: string }
      skin: { model: string }
    }
    expect(profile.profile.type).toBe("full")
    expect(profile.profile.uuid).toBe("069a79f4-44e9-4726-a5be-fca90e38aaf5")
    expect(profile.profile.name).toBe("Notch")
    expect(profile.skin.model).toBe("slim")
  })

  test("unknown component id throws without returning a patch", () => {
    const writer = new Writer().writeVarInt(1).writeVarInt(0).writeVarInt(9999)
    expect(() => readDataComponentPatch(new Reader(writer.finish()))).toThrow(UnsupportedComponentError)
  })
})
