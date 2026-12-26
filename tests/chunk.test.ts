import { expect, test } from "bun:test"
import { BlockStates } from "@dripleaf/protocol"
import { Chunk, type ChunkSection } from "../packages/bot/src/chunk"

const stateId = (name: string) => BlockStates.byId.findIndex((state) => state?.name === name)

test("section blockCount tracks transitions between air states and blocks", () => {
  const air = stateId("air")
  const caveAir = stateId("cave_air")
  const voidAir = stateId("void_air")
  const stone = stateId("stone")
  expect([air, caveAir, voidAir, stone].every((id) => id >= 0)).toBe(true)
  const section: ChunkSection = {
    blockCount: 0,
    blocks: { bits: 0, single: air, palette: null, longs: null, valuesPerLong: 0, mask: 0n },
    biomes: { bits: 0, single: 0, palette: null, longs: null, valuesPerLong: 0, mask: 0n },
  }
  const chunk = new Chunk(0, 0, [section], 0, 16)

  chunk.setBlockState(0, 0, 0, stone)
  expect(section.blockCount).toBe(1)
  chunk.setBlockState(0, 0, 0, caveAir)
  expect(section.blockCount).toBe(0)
  chunk.setBlockState(0, 0, 0, voidAir)
  expect(section.blockCount).toBe(0)
  chunk.setBlockState(0, 0, 0, stone)
  chunk.setBlockState(0, 0, 0, air)
  expect(section.blockCount).toBe(0)
})
