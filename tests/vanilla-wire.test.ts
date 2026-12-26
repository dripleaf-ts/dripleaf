import { describe, expect, test } from "bun:test"
import {
  PlayClientboundLightUpdatePacket,
  PlayClientboundLevelChunkWithLightPacket,
  PlayClientboundSetChunkCacheCenterPacket,
  PlayClientboundDebugChunkValuePacket,
  PlayClientboundChunksBiomesPacket,
  PlayClientboundLevelEventPacket,
  PlayClientboundSoundPacket,
  PlayServerboundMoveVehiclePacket,
  PlayServerboundCustomClickActionPacket,
  ConfigurationServerboundCustomClickActionPacket,
  PlayClientboundSystemChatPacket,
  PlayClientboundServerDataPacket,
  PlayClientboundContainerSetContentPacket,
  PlayServerboundContainerClickPacket,
  type ItemStack,
} from "dripleaf"

const systemChat = Buffer.from(
  "0a090004776974680a00000002080005636f6c6f72000461717561080004746578740004416c657800080000000c68656c6c6f20eda0bcedbcb10009000565787472610a0000000108000474657874000121010004626f6c64000100066974616c69630100010004626f6c64010800097472616e736c617465000e636861742e747970652e746578740000",
  "hex",
)
const containerClick = Buffer.from("0211000500000100050197080101039915c56e00019708010115c336cec200", "hex")

describe("vanilla 26.3 packet fixtures", () => {
  test("round-trips the carried item at the end of a container snapshot", () => {
    const frame = Buffer.from("0211010003010000", "hex")
    const packet = PlayClientboundContainerSetContentPacket.fromBuffer(frame)
    expect(packet.data).toMatchObject({ windowId: 2, stateId: 17, slots: [null], carriedItem: { id: 1, count: 3 } })
    expect(Buffer.from(packet.toBuffer())).toEqual(frame)
  })

  test("round-trips a plain-text server MOTD", () => {
    const frame = Buffer.from("08000548656c6c6f00", "hex")
    const packet = PlayClientboundServerDataPacket.fromBuffer(frame)
    expect(packet.data).toEqual({ motd: "Hello", icon: null })
    expect(Buffer.from(packet.toBuffer())).toEqual(frame)
  })

  test("round-trips the NBT int-array UUID in an entity hover event", () => {
    const frame = Buffer.from(
      "0a080004746578740004416c65780a000b686f7665725f6576656e740800046e616d650004416c6578080006616374696f6e000b73686f775f656e74697479080002696400106d696e6563726166743a706c617965720b000475756964000000042a80c56ca35e301287bbca4b7b31e38b000000",
      "hex",
    )
    const packet = PlayClientboundSystemChatPacket.fromBuffer(frame)
    expect(packet.data.content).toMatchObject({
      text: "Alex",
      hover_event: { action: "show_entity", id: "minecraft:player" },
    })
    expect(Buffer.from(packet.toBuffer())).toEqual(frame)
  })

  test("decodes and encodes rich system chat with mixed arguments, styles and supplementary text", () => {
    const data = {
      content: {
        with: [{ color: "aqua", text: "Alex" }, "hello 🌱"],
        extra: [{ text: "!", bold: false, italic: true }],
        bold: true,
        translate: "chat.type.text",
      },
      actionBar: false,
    }
    expect(PlayClientboundSystemChatPacket.fromBuffer(systemChat).data).toEqual(data)
    expect(Buffer.from(new PlayClientboundSystemChatPacket(data).toBuffer())).toEqual(systemChat)
  })

  test("preserves vanilla checksums when forwarding a container click", () => {
    const packet = PlayServerboundContainerClickPacket.fromBuffer(containerClick)
    expect(packet.data.changedSlots?.[0]).toMatchObject({
      slot: 5,
      item: { id: 1047, count: 1, componentChecksums: [{ kind: 3, checksum: 0x9915c56e }] },
    })
    expect(packet.data.carried?.componentChecksums).toEqual([{ kind: 21, checksum: 0xc336cec2 }])
    expect(Buffer.from(packet.toBuffer())).toEqual(containerClick)
  })

  test("decodes a light update with byte-array masks (26.3 layout)", () => {
    const frame = Buffer.concat([
      Buffer.from("01020001100000018010", "hex"),
      Buffer.alloc(2048, 0xab),
      Buffer.from("00", "hex"),
    ])
    const packet = PlayClientboundLightUpdatePacket.fromBuffer(frame)
    expect(packet.data.x).toBe(1)
    expect(packet.data.z).toBe(2)
    expect(packet.data.skyLightMask).toEqual(new Uint8Array())
    expect(packet.data.blockLightMask).toEqual(new Uint8Array([0x10]))
    expect(packet.data.skyLight).toHaveLength(1)
    expect(packet.data.skyLight[0]).toHaveLength(2048)
    expect(packet.data.blockLight).toEqual([])
    expect(Buffer.from(packet.toBuffer())).toEqual(frame)
  })

  test("decodes chunk light masks using the same vanilla light codec", () => {
    const frame = Buffer.concat([
      Buffer.from("ffffffff00000002000000", "hex"),
      Buffer.from("0001100000018010", "hex"),
      Buffer.alloc(2048, 0xab),
      Buffer.from("00", "hex"),
    ])
    const packet = PlayClientboundLevelChunkWithLightPacket.fromBuffer(frame)
    expect(packet.data.x).toBe(-1)
    expect(packet.data.z).toBe(2)
    expect(packet.data.blockLightMask).toEqual(new Uint8Array([0x10]))
    expect(packet.data.skyLight[0]).toHaveLength(2048)
    expect(Buffer.from(packet.toBuffer())).toEqual(frame)
  })

  test("decodes negative light-update and chunk-cache coordinates", () => {
    const position = Buffer.from("ffffffff0ffeffffff0f", "hex")
    const light = PlayClientboundLightUpdatePacket.fromBuffer(Buffer.concat([position, Buffer.alloc(6)]))
    const center = PlayClientboundSetChunkCacheCenterPacket.fromBuffer(position)
    expect([light.data.x, light.data.z]).toEqual([-1, -2])
    expect([center.data.x, center.data.z]).toEqual([-1, -2])
  })

  test("decodes vanilla packed debug chunk coordinates", () => {
    const frame = Buffer.from("00000005fffffffe0000", "hex")
    const packet = PlayClientboundDebugChunkValuePacket.fromBuffer(frame)
    expect(packet.data.chunkPos).toEqual({ x: -2, z: 5 })
    expect(Buffer.from(packet.toBuffer())).toEqual(frame)
  })

  test("decodes biome updates with vanilla packed chunk coordinates", () => {
    const frame = Buffer.from("0100000005fffffffe0107", "hex")
    const packet = PlayClientboundChunksBiomesPacket.fromBuffer(frame)
    expect(packet.data.chunks).toEqual([{ x: -2, z: 5, buffer: new Uint8Array([7]) }])
    expect(Buffer.from(packet.toBuffer())).toEqual(frame)
  })

  test("decodes signed vanilla level event data", () => {
    const frame = Buffer.from("000007d10000000000000000ffffffff00", "hex")
    const packet = PlayClientboundLevelEventPacket.fromBuffer(frame)
    expect(packet.data.eventType).toBe(2001)
    expect(packet.data.data).toBe(-1)
    expect(Buffer.from(packet.toBuffer())).toEqual(frame)
  })

  test("preserves a signed vanilla sound seed", () => {
    const frame = Buffer.from("01000000000000000000000000000000000000000000ffffffffffffffff", "hex")
    const packet = PlayClientboundSoundPacket.fromBuffer(frame)
    expect(packet.data.seed).toBe(-1n)
    expect(Buffer.from(packet.toBuffer())).toEqual(frame)
  })

  test("encodes vehicle movement with the vanilla on-ground flag", () => {
    const frame = Buffer.from("3ff0000000000000400000000000000040080000000000004080000040a0000001", "hex")
    const packet = PlayServerboundMoveVehiclePacket.fromBuffer(frame)
    expect(packet.data).toEqual({ position: { x: 1, y: 2, z: 3 }, yaw: 4, pitch: 5, onGround: true })
    expect(Buffer.from(packet.toBuffer())).toEqual(frame)
  })

  test("encodes custom click payloads as length-prefixed optional NBT in both states", () => {
    const none = Buffer.from("03613a620100", "hex")
    const present = Buffer.from("03613a620408000178", "hex")
    for (const Class of [PlayServerboundCustomClickActionPacket, ConfigurationServerboundCustomClickActionPacket]) {
      const empty = Class.fromBuffer(none)
      expect(empty.data).toEqual({ id: "a:b", payload: null })
      expect(Buffer.from(empty.toBuffer())).toEqual(none)
      const value = Class.fromBuffer(present)
      expect(value.data).toEqual({ id: "a:b", payload: { type: "string", value: "x" } })
      expect(Buffer.from(value.toBuffer())).toEqual(present)
    }
  })

  test("computes the same container-click checksums from local item components", () => {
    const pickaxe = (kind: number, component: number | boolean): ItemStack => ({
      id: 1047,
      count: 1,
      patch: { added: new Map([[kind, component]]), removed: new Set() },
    })
    const packet = new PlayServerboundContainerClickPacket({
      containerId: 2,
      stateId: 17,
      slot: 5,
      button: 0,
      mode: 0,
      changedSlots: [{ slot: 5, item: pickaxe(3, 7) }],
      carried: pickaxe(21, true),
    })
    expect(Buffer.from(packet.toBuffer())).toEqual(containerClick)
  })
})
