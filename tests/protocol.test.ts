import { describe, expect, test } from "bun:test"
import {
  Aes128,
  Cfb8,
  Encryption,
  FrameDecoder,
  FrameEncoder,
  chatToPlain,
  chatToSegments,
  decodePacket,
  nbtToPlain,
  packPosition,
  readAnonymousNbt,
  writeAnonymousNbt,
  type NbtValue,
} from "@dripleaf/protocol"
import { Chunk, decodeChunkData } from "dripleaf"
import { Reader, Writer } from "dripleaf/codec"
import { readEntityMetadata } from "@dripleaf/protocol"
import { offlineUuid } from "@dripleaf/auth"
import { PlayClientboundOpenScreenPacket } from "dripleaf/packets"
import { PlayClientboundSystemChatPacket } from "dripleaf/packets"
import { PlayClientboundTabListPacket } from "dripleaf/packets"
import {
  LoginClientboundEncryptionBeginPacket,
  PlayClientboundContainerSetSlotPacket,
  PlayClientboundSetEntityMotionPacket,
  PlayClientboundSectionBlocksUpdatePacket,
  PlayClientboundEntityEventPacket,
} from "@dripleaf/protocol"
import type { PacketClass } from "@dripleaf/protocol"

describe("varints and primitives", () => {
  test("encodes large low precision vectors without signed integer overflow", () => {
    const packet = new PlayClientboundSetEntityMotionPacket({
      entityId: 1,
      velocity: { x: 10_000_000_000, y: 0, z: 0 },
    })
    const velocity = PlayClientboundSetEntityMotionPacket.fromBuffer(packet.toBuffer()).data.velocity
    expect(velocity.x).toBeCloseTo(10_000_000_000, -4)
  })
  test("round trips varints", () => {
    for (const value of [0, 1, 127, 128, 255, 300, 16384, 2 ** 31 - 1, 2 ** 32 - 1]) {
      const writer = new Writer().writeVarInt(value)
      expect(new Reader(writer.finish()).readVarInt()).toBe(value >>> 0)
    }
  })

  test("round trips varlongs", () => {
    for (const value of [0n, 1n, 127n, 128n, 2n ** 31n, 2n ** 63n - 1n]) {
      const writer = new Writer().writeVarLong(value)
      expect(new Reader(writer.finish()).readVarLong()).toBe(value)
    }
  })

  test("round trips packed positions", () => {
    for (const pos of [
      { x: 0, y: 0, z: 0 },
      { x: 1000, y: 64, z: -2000 },
      { x: -33554432, y: -2048, z: 33554431 },
    ]) {
      const reader = new Reader(new Writer().writePosition(pos).finish())
      expect(reader.readPosition()).toEqual(pos)
    }
    expect(packPosition({ x: 1, y: 2, z: 3 })).not.toBe(0n)
  })

  test("round trips strings and uuids", () => {
    const uuid = "069a79f4-44e9-4726-a5be-fca90e38aaf5"
    const reader = new Reader(new Writer().writeString("héllo").writeUUID(uuid).finish())
    expect(reader.readString()).toBe("héllo")
    expect(reader.readUUID()).toBe(uuid)
  })

  test("enforces string limits after decoding UTF-8", () => {
    expect(new Reader(new Writer().writeString("é").finish()).readString(1)).toBe("é")
    expect(() => new Reader(new Writer().writeString("abc").finish()).readString(1)).toThrow("exceeds 1")
    expect(() => new Reader(Uint8Array.of(1, 0xc3)).readString()).toThrow("invalid UTF-8")
  })

  test("rejects UUIDs with invalid hex or misplaced separators", () => {
    expect(() => new Writer().writeUUID("x".repeat(32))).toThrow("bad UUID")
    expect(() => new Writer().writeUUID("-" + "0".repeat(32))).toThrow("bad UUID")
    expect(new Reader(new Writer().writeUUID("0".repeat(32)).finish()).readUUID()).toBe(
      "00000000-0000-0000-0000-000000000000",
    )
  })
})

describe("nbt", () => {
  test("matches Java's modified UTF-8 for NUL and supplementary characters", () => {
    const bytes = Buffer.from("08000b41c080c3a9eda0bdedba80", "hex")
    const tag: NbtValue = { type: "string", value: "A\0é🚀" }
    expect(readAnonymousNbt(new Reader(bytes))).toEqual(tag)

    const writer = new Writer()
    writeAnonymousNbt(writer, tag)
    expect(Buffer.from(writer.finish())).toEqual(bytes)
  })

  test("rejects overflowed string lengths and mismatched list tags", () => {
    expect(() => writeAnonymousNbt(new Writer(), { type: "string", value: "é".repeat(32768) })).toThrow(
      "exceeds 65535 bytes",
    )
    expect(() =>
      writeAnonymousNbt(new Writer(), { type: "list", elementType: 3, value: [{ type: "string", value: "hi" }] }),
    ).toThrow("must match tag type")
  })

  test("renders chat style bytes and honors explicit false on children", () => {
    const writer = new Writer()
    writeAnonymousNbt(writer, {
      type: "compound",
      value: {
        text: { type: "string", value: "parent" },
        bold: { type: "byte", value: 1 },
        extra: {
          type: "list",
          elementType: 10,
          value: [
            { type: "compound", value: { text: { type: "string", value: "child" }, bold: { type: "byte", value: 0 } } },
          ],
        },
      },
    })
    const packet = PlayClientboundSystemChatPacket.fromBuffer(writer.writeBool(false).finish())
    expect(chatToSegments(packet.data.content).map(({ style }) => style.bold)).toEqual([true, false])
  })

  test("round trips a compound", () => {
    const tag: NbtValue = {
      type: "compound",
      value: {
        text: { type: "string", value: "hello" },
        count: { type: "int", value: 42 },
        list: {
          type: "list",
          elementType: 3,
          value: [
            { type: "int", value: 1 },
            { type: "int", value: 2 },
          ],
        },
      },
    }
    const writer = new Writer()
    writeAnonymousNbt(writer, tag)
    expect(readAnonymousNbt(new Reader(writer.finish()))).toEqual(tag)
  })

  test("preserves special compound keys and bigint longs in plain conversion", () => {
    const tag: NbtValue = {
      type: "compound",
      value: Object.fromEntries([
        ["__proto__", { type: "long", value: 9_007_199_254_740_993n }],
        ["constructor", { type: "longArray", value: [9_007_199_254_740_993n] }],
      ]),
    }
    const writer = new Writer()
    writeAnonymousNbt(writer, tag)
    const decoded = readAnonymousNbt(new Reader(writer.finish()))
    expect(Object.keys(decoded.type === "compound" ? decoded.value : {})).toEqual(["__proto__", "constructor"])
    expect(decoded).toEqual(tag)
    expect(nbtToPlain(decoded)).toEqual(
      Object.fromEntries([
        ["__proto__", 9_007_199_254_740_993n],
        ["constructor", [9_007_199_254_740_993n]],
      ]),
    )
  })
})

describe("aes", () => {
  test("matches the FIPS-197 test vector", () => {
    const key = Uint8Array.from([
      0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ])
    const plain = Uint8Array.from([
      0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ])
    const expected = Buffer.from("69c4e0d86a7b0430d8cdb78070b4c55a", "hex")
    expect(Buffer.from(new Aes128(key).encryptBlock(plain))).toEqual(expected)
  })

  test("cfb8 matches node's aes-128-cfb8", () => {
    const key = Uint8Array.from([
      0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ])
    const plain = new TextEncoder().encode("hello minecraft encryption test 1234567890")
    const expected = "62bfe8a32e18aae6c3ade49c847c0a5bdeafbb86350709456f00dd3d66623c7b716cbb428ad096f75f30"
    const encrypted = new Cfb8(key).encrypt(plain)
    expect(Buffer.from(encrypted).toString("hex")).toBe(expected)
    expect(Buffer.from(new Cfb8(key).decrypt(encrypted)).toString()).toBe("hello minecraft encryption test 1234567890")
  })
})

describe("framing", () => {
  const packets: [number, Uint8Array][] = [
    [0x00, new Uint8Array([1, 2, 3])],
    [0x2c, new Uint8Array(500).fill(7)],
  ]

  test("round trips uncompressed frames", () => {
    const encoder = new FrameEncoder()
    const decoder = new FrameDecoder(() => {})
    const seen: ReturnType<typeof decodePacket>[] = []
    const decoderWithSink = new FrameDecoder((packet) => seen.push(decodePacket(packet)))
    for (const [id, payload] of packets) decoderWithSink.push(encoder.encode(id, payload))
    expect(seen).toHaveLength(packets.length)
    expect(seen[0]).toEqual({ id: packets[0][0], payload: packets[0][1] })
    expect(seen[1]).toEqual({ id: packets[1][0], payload: packets[1][1] })
    void decoder
  })

  test("round trips compressed frames", () => {
    const encoder = new FrameEncoder()
    const decoder = new FrameDecoder(() => {})
    encoder.compressionThreshold = 32
    decoder.compressionThreshold = 32
    const seen: ReturnType<typeof decodePacket>[] = []
    const sink = new FrameDecoder((packet) => seen.push(decodePacket(packet)))
    sink.compressionThreshold = 32
    for (const [id, payload] of packets) sink.push(encoder.encode(id, payload))
    expect(seen).toEqual(packets.map(([id, payload]) => ({ id, payload })))
    void decoder
  })

  test("round trips encrypted frames", () => {
    const secret = new Uint8Array(16).fill(9)
    const encoder = new FrameEncoder()
    const decoder = new FrameDecoder((packet) => {
      const decoded = decodePacket(packet)
      expect(decoded.payload).toEqual(new Uint8Array([4, 5, 6]))
    })
    encoder.encryption = new Encryption(secret)
    decoder.encryption = new Encryption(secret)
    decoder.push(encoder.encode(0x42, new Uint8Array([4, 5, 6])))
  })
})

describe("chunk sections", () => {
  test("decodes a single valued block container", () => {
    const writer = new Writer()
    writer.writeI16(1).writeI16(0).writeU8(0).writeVarInt(1)
    writer.writeU8(0).writeVarInt(0)
    const sections = decodeChunkData(writer.finish(), 0, 16)
    const chunk = new Chunk(0, 0, sections, 0, 16)
    expect(chunk.getBlockState(0, 0, 0)).toBe(1)
    expect(chunk.getBlockState(15, 15, 15)).toBe(1)
  })

  test("decodes an indirect palette", () => {
    const writer = new Writer()
    writer.writeI16(1).writeI16(0).writeU8(4)
    writer.writeVarInt(2).writeVarInt(0).writeVarInt(5)
    for (let i = 0; i < 256; i++) writer.writeI64(i === 0 ? 1n : 0n)
    writer.writeU8(0).writeVarInt(0)
    const sections = decodeChunkData(writer.finish(), 0, 16)
    const chunk = new Chunk(0, 0, sections, 0, 16)
    expect(chunk.getBlockState(0, 0, 0)).toBe(5)
    expect(chunk.getBlockState(1, 0, 0)).toBe(0)
  })
})

describe("built-in packets", () => {
  function roundTrip<D>(PacketClass: PacketClass<D>, value: D): D {
    const writer = new Writer()
    new PacketClass(value).write(writer)
    return PacketClass.read(new Reader(writer.finish())).data
  }

  test("multi block change round trips", () => {
    const value = {
      sectionX: -1,
      sectionY: -4,
      sectionZ: 2,
      blocks: [
        { stateId: 9, x: 1, y: 2, z: 3 },
        { stateId: 16384, x: 0, y: 15, z: 15 },
      ],
    }
    expect(roundTrip(PlayClientboundSectionBlocksUpdatePacket, value)).toEqual(value)
  })

  test("slot packets round trip without components", () => {
    const value = {
      windowId: 0,
      stateId: 4,
      slot: 36,
      item: { id: 28, count: 3, patch: { added: new Map<number, unknown>(), removed: new Set<number>() } },
    }
    expect(roundTrip(PlayClientboundContainerSetSlotPacket, value)).toEqual(value)
    expect(roundTrip(PlayClientboundContainerSetSlotPacket, { windowId: 0, stateId: 5, slot: 37, item: null })).toEqual(
      {
        windowId: 0,
        stateId: 5,
        slot: 37,
        item: null,
      },
    )
  })

  test("encryption request round trips", () => {
    const value = {
      serverId: "",
      publicKey: new Uint8Array([1, 2, 3]),
      verifyToken: new Uint8Array([4, 5, 6, 7]),
      shouldAuthenticate: true,
    }
    expect(roundTrip(LoginClientboundEncryptionBeginPacket, value)).toEqual(value)
  })
})

describe("entity metadata", () => {
  test("entity event byte retains its signed value", () => {
    const packet = PlayClientboundEntityEventPacket.fromBuffer(Uint8Array.of(0, 0, 0, 1, 255))
    expect(packet.data).toEqual({ entityId: 1, eventId: -1 })
    expect([...packet.toBuffer()]).toEqual([0, 0, 0, 1, 255])
  })

  test("decodes signed byte, varint and varlong metadata", () => {
    const writer = new Writer()
    writer.writeU8(0).writeVarInt(0).writeI8(-1)
    writer.writeU8(1).writeVarInt(1).writeVarInt(-1)
    writer.writeU8(2).writeVarInt(2).writeVarLong(-1n)
    writer.writeU8(0xff)
    const entries = readEntityMetadata(new Reader(writer.finish()))
    expect(entries.map((entry) => entry.value)).toEqual([-1, -1, -1n])
  })

  test("decodes simple metadata values", () => {
    const writer = new Writer()
    writer.writeU8(0).writeVarInt(0).writeU8(5)
    writer.writeU8(1).writeVarInt(1).writeVarInt(300)
    writer.writeU8(2).writeVarInt(8).writeBool(true)
    writer.writeU8(3).writeVarInt(20).writeVarInt(5)
    writer.writeU8(0xff)
    const entries = readEntityMetadata(new Reader(writer.finish()))
    expect(entries).toEqual([
      { index: 0, type: 0, value: 5 },
      { index: 1, type: 1, value: 300 },
      { index: 2, type: 8, value: true },
      { index: 3, type: 20, value: 5 },
    ])
  })
})

describe("ui packets", () => {
  test("tab list round trips text", () => {
    const writer = new Writer()
    new PlayClientboundTabListPacket({ header: "header", footer: "footer" }).write(writer)
    const value = PlayClientboundTabListPacket.read(new Reader(writer.finish())).data
    expect(chatToPlain(value.header)).toBe("header")
    expect(chatToPlain(value.footer)).toBe("footer")
  })

  test("open screen round trips", () => {
    const writer = new Writer()
    new PlayClientboundOpenScreenPacket({ containerId: 4, menuType: 2, title: "Chest" }).write(writer)
    const value = PlayClientboundOpenScreenPacket.read(new Reader(writer.finish())).data
    expect(value.containerId).toBe(4)
    expect(value.menuType).toBe(2)
    expect(chatToPlain(value.title)).toBe("Chest")
  })
})

describe("auth helpers", () => {
  test("offline uuid is a stable v3 uuid", () => {
    const uuid = offlineUuid("DripleafBot")
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(offlineUuid("DripleafBot")).toBe(uuid)
    expect(offlineUuid("someone else")).not.toBe(uuid)
  })
})
