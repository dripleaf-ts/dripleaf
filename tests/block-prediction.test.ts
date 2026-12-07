import { describe, expect, test } from "bun:test"
import { BlockPrediction } from "../packages/bot/src/block-prediction"
import { Chunk } from "../packages/bot/src/chunk"
import type { HitResult } from "../packages/bot/src/raycast"
import { World } from "../packages/bot/src/world"

const AIR = 0
const STONE = 1
const DIRT = 10

function testWorld(blocks: [number, number, number, number][] = []): World {
  const world = new World()
  const chunks = new Set(["0,0"])
  for (const [x, , z] of blocks) chunks.add(`${x >> 4},${z >> 4}`)
  for (const key of chunks) {
    const [cx, cz] = key.split(",").map(Number)
    world.chunks.set(key, new Chunk(cx, cz, [], world.minY, world.height))
  }
  for (const [x, y, z, stateId] of blocks) world.setBlockState(x, y, z, stateId)
  return world
}

function state(world: World, x: number, y: number, z: number): number | null {
  return world.getBlock(x, y, z)?.stateId ?? null
}

function upHit(x: number, y: number, z: number): HitResult {
  return {
    position: { x, y, z },
    face: 1,
    point: { x: x + 0.5, y: y + 1, z: z + 0.5 },
    distance: 1,
  }
}

describe("block prediction", () => {
  test("accepted place keeps the predicted block", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const prediction = BlockPrediction.forWorld(world)

    const result = prediction.predictPlace(upHit(0, 0, 0), DIRT)
    expect(result?.seq).toBe(1)
    expect(state(world, 0, 1, 0)).toBe(DIRT)

    prediction.handleBlockUpdate({ position: { x: 0, y: 1, z: 0 }, stateId: DIRT })
    prediction.handleBlockChangedAck({ sequence: result!.seq })

    expect(state(world, 0, 1, 0)).toBe(DIRT)
    expect(prediction.pending).toHaveLength(0)
  })

  test("rejected place is rolled back when an ack arrives without an update", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const prediction = BlockPrediction.forWorld(world)

    const result = prediction.predictPlace(upHit(0, 0, 0), DIRT)
    expect(state(world, 0, 1, 0)).toBe(DIRT)

    prediction.ack(result!.seq)

    expect(state(world, 0, 1, 0)).toBe(AIR)
    expect(prediction.pending).toHaveLength(0)
  })

  test("accepted dig stays air", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const prediction = BlockPrediction.forWorld(world)

    const result = prediction.predictDig({ x: 0, y: 0, z: 0 })
    expect(state(world, 0, 0, 0)).toBe(AIR)

    prediction.handleBlockUpdate({ position: { x: 0, y: 0, z: 0 }, stateId: AIR })
    prediction.ack(result!.seq)

    expect(state(world, 0, 0, 0)).toBe(AIR)
    expect(prediction.pending).toHaveLength(0)
  })

  test("cumulative ack handles out-of-order delivery", () => {
    const world = testWorld([
      [0, 0, 0, STONE],
      [1, 0, 0, STONE],
    ])
    const prediction = BlockPrediction.forWorld(world)

    prediction.predictDig({ x: 0, y: 0, z: 0 })
    prediction.predictDig({ x: 1, y: 0, z: 0 })

    prediction.handleBlockUpdate({ position: { x: 0, y: 0, z: 0 }, stateId: AIR })
    prediction.ack(2)
    prediction.ack(1)

    expect(state(world, 0, 0, 0)).toBe(AIR)
    expect(state(world, 1, 0, 0)).toBe(STONE)
    expect(prediction.pending).toHaveLength(0)
  })

  test("section updates are applied through the same path", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const prediction = BlockPrediction.forWorld(world)

    prediction.predictDig({ x: 0, y: 0, z: 0 })
    prediction.handleSectionBlocksUpdate({
      sectionX: 0,
      sectionY: 0,
      sectionZ: 0,
      blocks: [{ x: 0, y: 0, z: 0, stateId: AIR }],
    })
    prediction.ack(1)

    expect(state(world, 0, 0, 0)).toBe(AIR)
  })

  test("chained predictions on one position roll back to the last server state", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const prediction = BlockPrediction.forWorld(world)

    prediction.predictPlace(upHit(0, 0, 0), DIRT)
    prediction.predictDig({ x: 0, y: 1, z: 0 })
    expect(state(world, 0, 1, 0)).toBe(AIR)

    prediction.ack(2)

    expect(state(world, 0, 1, 0)).toBe(AIR)
    expect(prediction.pending).toHaveLength(0)
  })

  test("queue cap rolls back the oldest prediction", () => {
    const world = testWorld([
      [0, 0, 0, STONE],
      [1, 0, 0, STONE],
      [2, 0, 0, STONE],
    ])
    const prediction = new BlockPrediction(
      {
        getBlock: (pos) => world.getBlock(pos.x, pos.y, pos.z)?.stateId ?? null,
        setBlock: (pos, stateId) => world.setBlockState(pos.x, pos.y, pos.z, stateId),
      },
      { maxPending: 2 },
    )

    prediction.predictDig({ x: 0, y: 0, z: 0 })
    prediction.predictDig({ x: 1, y: 0, z: 0 })
    prediction.predictDig({ x: 2, y: 0, z: 0 })

    expect(prediction.pending.map((p) => p.seq)).toEqual([2, 3])
    expect(state(world, 0, 0, 0)).toBe(STONE)
    expect(state(world, 1, 0, 0)).toBe(AIR)
    expect(state(world, 2, 0, 0)).toBe(AIR)
  })
})
