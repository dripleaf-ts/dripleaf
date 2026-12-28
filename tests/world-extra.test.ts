import { describe, expect, test } from "bun:test"
import { Chunk, World, createBot } from "dripleaf"
import { Blocks } from "../packages/registry/src/blocks"
import { PlayClientboundRespawnPacket, SpawnInfo, Writer, type ChunkData } from "@dripleaf/protocol"
import { WorldEnvironment } from "../packages/bot/src/world-extra"

function writeBiomeContainer(writer: Writer, palette: number[], values: number[], bits: number): void {
  if (bits === 0) {
    writer.writeU8(0).writeVarInt(palette[0] ?? 0)
    return
  }
  writer.writeU8(bits)
  writer.writeVarInt(palette.length)
  for (const entry of palette) writer.writeVarInt(entry)
  const valuesPerLong = Math.floor(64 / bits)
  for (let start = 0; start < values.length; start += valuesPerLong) {
    let packed = 0n
    for (let slot = 0; slot < valuesPerLong; slot++) {
      const value = values[start + slot] ?? 0
      packed |= BigInt(value) << BigInt(slot * bits)
    }
    writer.writeI64(BigInt.asIntN(64, packed))
  }
}

function chunkData(data: Uint8Array, blockEntities: ChunkData["blockEntities"] = []): ChunkData {
  return {
    x: 0,
    z: 0,
    heightmaps: [],
    data,
    blockEntities,
    skyLightMask: new Uint8Array(),
    blockLightMask: new Uint8Array(),
    emptySkyLightMask: new Uint8Array(),
    emptyBlockLightMask: new Uint8Array(),
    skyLight: [],
    blockLight: [],
  }
}

function oneSectionBiomes(biomeContainer: (writer: Writer) => void): Uint8Array {
  const writer = new Writer()
  writer.writeI16(0).writeI16(0).writeU8(0).writeVarInt(0)
  biomeContainer(writer)
  return writer.finish()
}

describe("chunk biomes", () => {
  test("waits for a loaded chunk and finds the nearest matching block", async () => {
    const world = new World(0, 16)
    const center = { x: 0, y: 4, z: 0 }
    const waiting = world.waitForChunk(center)
    expect(world.findBlock("chest", { center })).toBeUndefined()
    const chunk = world.loadChunk(chunkData(oneSectionBiomes((writer) => writeBiomeContainer(writer, [0], [], 0))))
    expect(await waiting).toBe(chunk)
    world.setBlockState(4, 4, 0, Blocks.byName.chest!.min)
    world.setBlockState(2, 4, 0, Blocks.byName.chest!.min)
    expect(world.findBlock("minecraft:chest", { center })).toMatchObject({ x: 2, y: 4, z: 0 })
    expect(world.findBlock("chest", { center, radius: 1 })).toBeUndefined()
    const controller = new AbortController()
    const cancelled = world.waitForChunk({ x: 100, z: 100 }, { signal: controller.signal })
    controller.abort(new Error("cancelled"))
    await expect(cancelled).rejects.toThrow("cancelled")
    const cleared = world.waitForChunk({ x: 100, z: 100 })
    world.clear()
    await expect(cleared).rejects.toThrow("world cleared")
  })

  test("rejects invalid waits and floors negative fractional positions", async () => {
    const world = new World(0, 16)
    const packet = chunkData(oneSectionBiomes((writer) => writeBiomeContainer(writer, [0], [], 0)))
    world.loadChunk(packet)
    for (const timeout of [-1, NaN, Infinity, 2 ** 31]) {
      await expect(world.waitForChunk({ x: 0, z: 0 }, { timeout })).rejects.toThrow(RangeError)
    }
    for (const x of [NaN, Infinity, 2 ** 32]) {
      await expect(world.waitForChunk({ x, z: 0 })).rejects.toThrow(RangeError)
    }
    const waiting = world.waitForChunk({ x: -0.5, z: 0 })
    const chunk = world.loadChunk({ ...packet, x: -1 })
    expect(await waiting).toBe(chunk)
  })

  test("rejects pending chunk waits on bot disconnect", async () => {
    const bot = createBot({ host: "localhost", physics: false })
    const pending = bot.world.waitForChunk({ x: 0, z: 0 })
    const alsoPending = bot.world.waitForChunk({ x: 0, z: 0 })
    bot.events.emit("end", {})
    await expect(pending).rejects.toThrow("bot disconnected")
    await expect(alsoPending).rejects.toThrow("bot disconnected")
  })

  test("world reads floor fractional coordinates across negative chunk boundaries", () => {
    const world = new World(-16, 16)
    const packet = chunkData(oneSectionBiomes((writer) => writeBiomeContainer(writer, [3], [], 0)))
    const chunk = world.loadChunk({ ...packet, x: -1, z: -2 })
    const position = { x: -0.5, y: -0.5, z: -16.5 }
    world.setBlockState(-1, -1, -17, Blocks.byName.chest!.min)

    expect(world.getChunk(position.x, position.z)).toBe(chunk)
    expect(world.isLoadedAt(position.x, position.z)).toBe(true)
    expect(world.blockAt(position)).toMatchObject({ x: -1, y: -1, z: -17, name: "chest" })
    expect(world.getBiome(position.x, position.y, position.z)).toBe(3)
    expect(world.blockAt({ ...position, y: NaN })).toBeUndefined()
  })

  test("only finds air within loaded sections even with a very large radius", () => {
    const world = new World(0, 48)
    const data = oneSectionBiomes((writer) => writeBiomeContainer(writer, [0], [], 0))
    const section = new World(0, 16).loadChunk(chunkData(data)).sections[0]!
    world.chunks.set("0,0", new Chunk(0, 0, [null, section], 0, 48))
    const center = { x: 0, y: 1, z: 0 }
    expect(world.findBlock("air", { center, radius: 14 })).toBeUndefined()
    expect(world.findBlock("air", { center, radius: 1e9 })).toMatchObject({ x: 0, y: 16, z: 0 })
    expect(world.findBlock("air", { center: { ...center, y: 32 }, radius: 0 })).toBeUndefined()
    expect(() => world.findBlock("air", { center: { ...center, y: Infinity } })).toThrow(RangeError)
  })

  test("reads a 4x4x4 paletted biome container", () => {
    const data = oneSectionBiomes((writer) => {
      const values = new Array<number>(64).fill(0)
      values[1] = 1
      values[4] = 1
      values[16] = 1
      writeBiomeContainer(writer, [1, 7], values, 2)
    })
    const world = new World(0, 16)
    world.loadChunk(chunkData(data))

    expect(world.getBiome(0, 0, 0)).toBe(1)
    expect(world.getBiome(4, 0, 0)).toBe(7)
    expect(world.getBiome(0, 0, 4)).toBe(7)
    expect(world.getBiome(0, 4, 0)).toBe(7)
    expect(world.getBiome(13, 13, 13)).toBe(1)
    expect(world.getBiome(0, 16, 0)).toBeNull()
  })

  test("applies a chunks_biomes payload", () => {
    const world = new World(0, 16)
    world.loadChunk(chunkData(oneSectionBiomes((writer) => writeBiomeContainer(writer, [1], [], 0))))

    const buffer = new Writer().writeU8(0).writeVarInt(42).finish()
    world.applyChunkBiomes({ chunks: [{ x: 0, z: 0, buffer }] })

    expect(world.getBiome(0, 0, 0)).toBe(42)
    expect(world.getBiome(15, 15, 15)).toBe(42)
  })
})

describe("block entities", () => {
  const nbt = { type: "compound" as const, value: {} }
  const data = oneSectionBiomes((writer) => writeBiomeContainer(writer, [0], [], 0))

  test("loads, updates and removes block entities", () => {
    const world = new World(0, 16)
    world.loadChunk(chunkData(data, [{ x: 2, y: 4, z: 3, type: 1, nbt }]))

    expect(world.getBlockEntity(2, 4, 3)).toMatchObject({ x: 2, y: 4, z: 3, type: 1 })
    expect(world.getBlockEntity(1, 4, 3)).toBeNull()

    const updated = world.setBlockEntity({ position: { x: 2, y: 4, z: 3 }, type: 2, nbt })
    expect(updated?.type).toBe(2)
    expect(world.getBlockEntity(2, 4, 3)?.type).toBe(2)

    // state-only changes of the same block keep the entity; replacing the
    // block with a different one (here: air) removes it
    const chest = Blocks.byName["chest"]!
    world.setBlockState(2, 4, 3, chest.min)
    world.setBlockEntity({ position: { x: 2, y: 4, z: 3 }, type: 2, nbt })
    world.setBlockState(2, 4, 3, chest.min + 1)
    expect(world.getBlockEntity(2, 4, 3)?.type).toBe(2)

    world.setBlockState(2, 4, 3, 0)
    expect(world.getBlockEntity(2, 4, 3)).toBeNull()
  })

  test("drops entities when the chunk unloads", () => {
    const world = new World(0, 16)
    world.loadChunk(chunkData(data, [{ x: 0, y: 0, z: 0, type: 1, nbt }]))
    world.unloadChunk(0, 0)

    expect(world.getBlockEntity(0, 0, 0)).toBeNull()
    expect(world.setBlockEntity({ position: { x: 0, y: 0, z: 0 }, type: 1, nbt })).toBeNull()
  })
})

describe("world environment", () => {
  test("tracks weather, time, ticking and view state", () => {
    const environment = new WorldEnvironment()

    environment.applyGameEvent({ reason: 7, value: 0.5 })
    environment.applyGameEvent({ reason: 8, value: 0.25 })
    expect(environment.rainLevel).toBe(0.5)
    expect(environment.thunderLevel).toBe(0.25)
    expect(environment.raining).toBe(true)
    expect(environment.thundering).toBe(true)

    environment.applyGameEvent({ reason: 2, value: 0 })
    expect(environment.rainLevel).toBe(0)
    expect(environment.raining).toBe(false)

    environment.applyTime({
      gameTime: 1234n,
      clocks: [{ clockId: 3, time: 99n, partialTick: 0.5, rate: 1 }],
    })
    expect(environment.gameTime).toBe(1234n)
    expect(environment.clock(3)).toEqual({ time: 99n, partialTick: 0.5, rate: 1 })

    environment.applyTickingState({ tickRate: 10, frozen: true })
    expect(environment.ticking).toEqual({ tickRate: 10, frozen: true })

    environment.applySimulationDistance({ distance: 6 })
    expect(environment.simulationDistance).toBe(6)

    environment.applyChunkCacheCenter({ x: 4, z: -2 })
    environment.applyChunkCacheRadius({ radius: 9 })
    expect(environment.chunkCacheCenter).toEqual({ x: 4, z: -2 })
    expect(environment.chunkCacheRadius).toBe(9)

    environment.reset()
    expect(environment.gameTime).toBe(0n)
    expect(environment.clock(3)).toBeUndefined()
    expect(environment.simulationDistance).toBe(0)
  })
})

test("Bot clears world caches and applies dimension settings on respawn", () => {
  const bot = createBot({ host: "localhost", physics: false })
  bot.state = "play"
  const respawnIn = (name: string) => {
    const packet = new PlayClientboundRespawnPacket({
      worldState: new SpawnInfo(0, name, 0n, "survival", null, false, false, null, 0, 64),
      copyMetadata: 0,
    })
    bot.connection.receiveFrame(new Writer().writeVarInt(packet.id).writeBytes(packet.toBuffer()).finish())
  }
  const cacheBlockEntity = () => {
    bot.world.chunks.set("0,0", new Chunk(0, 0, [], bot.world.minY, bot.world.height))
    return bot.world.setBlockEntity({ position: { x: 0, y: 64, z: 0 }, type: 1, nbt: { type: "compound", value: {} } })
  }

  expect(cacheBlockEntity()).not.toBeNull()
  respawnIn("minecraft:the_nether")
  expect(bot.world.minY).toBe(0)
  expect(bot.world.height).toBe(256)
  expect(bot.physics.fastLava).toBe(true)

  expect(cacheBlockEntity()).not.toBeNull()
  respawnIn("minecraft:the_end")
  expect(bot.world.height).toBe(256)
  expect(bot.physics.fastLava).toBe(false)
  expect(bot.world.chunks.size).toBe(0)
  expect(bot.world.blockEntities.size).toBe(0)
})

describe("chunk light", () => {
  test("stores sky/block light by padded section bits and applies partial updates", () => {
    const world = new World(0, 16)
    const skySection = new Uint8Array(2048).fill(0xab)
    const packet: ChunkData = {
      ...chunkData(oneSectionBiomes((writer) => writeBiomeContainer(writer, [0], [], 0))),
      skyLightMask: new Uint8Array([0b011]),
      emptySkyLightMask: new Uint8Array([0]),
      blockLightMask: new Uint8Array([0]),
      emptyBlockLightMask: new Uint8Array([0b010]),
      skyLight: [new Uint8Array(2048).fill(0x11), skySection],
      blockLight: [],
    }
    world.loadChunk(packet)

    // padding bit consumed the first array; real section holds the second
    expect(world.getSkyLight(0, 0, 0)).toBe(0xb)
    expect(world.getSkyLight(1, 0, 0)).toBe(0xa)
    expect(world.getBlockLight(0, 0, 0)).toBe(0)
    expect(world.getLightLevel(1, 0, 0)).toBe(0xa)
    expect(world.getSkyLight(0, 99, 0)).toBeNull()
    expect(world.getSkyLight(9999, 0, 0)).toBeNull()

    world.applyLightUpdate({
      x: 0,
      z: 0,
      skyLightMask: new Uint8Array([0b010]),
      blockLightMask: new Uint8Array([0b010]),
      emptySkyLightMask: new Uint8Array([0]),
      emptyBlockLightMask: new Uint8Array([0]),
      skyLight: [new Uint8Array(2048).fill(0x22)],
      blockLight: [new Uint8Array(2048).fill(0x77)],
    })
    expect(world.getSkyLight(0, 0, 0)).toBe(2)
    expect(world.getBlockLight(0, 0, 0)).toBe(7)
    expect(world.getLightLevel(0, 0, 0)).toBe(7)
  })
})
