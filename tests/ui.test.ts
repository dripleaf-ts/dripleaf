import {
  PlayClientboundBossEventPacket,
  PlayClientboundInitializeBorderPacket,
  PlayClientboundSetBorderCenterPacket,
  PlayClientboundSetBorderSizePacket,
  PlayServerboundContainerClickPacket,
  PlayServerboundSetCreativeModeSlotPacket,
} from "@dripleaf/protocol"
import { describe, expect, test } from "bun:test"
import { Reader, Writer, chatToPlain, readEntityMetadata, type PacketClass } from "@dripleaf/protocol"

function roundTrip<D>(PacketClass: PacketClass<D>, value: D): D {
  const writer = new Writer()
  new PacketClass(value).write(writer)
  return PacketClass.read(new Reader(writer.finish())).data
}

describe("ui packets", () => {
  test("boss bar add round trips", () => {
    const value = {
      id: "00000000-0000-0000-0000-000000000001",
      operation: 0,
      name: "Boss",
      progress: 0.5,
      color: 2,
      overlay: 1,
      properties: 3,
    }
    const parsed = roundTrip(PlayClientboundBossEventPacket, value)
    expect(parsed.id).toBe(value.id)
    expect(parsed.operation).toBe(0)
    expect(chatToPlain(parsed.name)).toBe("Boss")
    expect(parsed.progress).toBe(0.5)
    expect(parsed.color).toBe(2)
    expect(parsed.overlay).toBe(1)
    expect(parsed.properties).toBe(3)
  })

  test("world border round trips", () => {
    const value = {
      centerX: 1.5,
      centerZ: -2.5,
      oldSize: 100,
      newSize: 200,
      lerpTime: 20n,
      absoluteMaxSize: 29999984,
      warningBlocks: 5,
      warningTime: 15,
    }
    expect(roundTrip(PlayClientboundInitializeBorderPacket, value)).toEqual(value)
    expect(roundTrip(PlayClientboundSetBorderCenterPacket, { x: 3, z: 4 })).toEqual({ x: 3, z: 4 })
    expect(roundTrip(PlayClientboundSetBorderSizePacket, { size: 42 })).toEqual({ size: 42 })
  })

  test("container click round trips with empty carried item", () => {
    const value = { containerId: 0, stateId: 3, slot: 36, button: 0, mode: 0, carried: null }
    expect(roundTrip(PlayServerboundContainerClickPacket, value)).toEqual(value)
  })

  test("creative slot round trips", () => {
    expect(
      roundTrip(PlayServerboundSetCreativeModeSlotPacket, {
        slot: 36,
        item: { id: 1, count: 64, patch: { added: new Map<number, unknown>(), removed: new Set<number>() } },
      }),
    ).toEqual({
      slot: 36,
      item: { id: 1, count: 64, patch: { added: new Map<number, unknown>(), removed: new Set<number>() } },
    })
  })
})

describe("metadata particles", () => {
  test("dust particle metadata advances correctly", () => {
    const writer = new Writer()
    writer.writeU8(0).writeVarInt(16).writeVarInt(21).writeU32(0xff0000).writeF32(1.5)
    writer.writeU8(1).writeVarInt(8).writeBool(false)
    writer.writeU8(0xff)
    const entries = readEntityMetadata(new Reader(writer.finish()))
    expect(entries).toHaveLength(2)
    expect(entries[0].type).toBe(16)
    expect(entries[1].value).toBe(false)
  })
})
