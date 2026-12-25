import { describe, expect, test } from "bun:test"
import { Chunk } from "../packages/bot/src/chunk"
import {
  buildBlockPlacePayload,
  canPlaceAt,
  placementPosition,
  raycast,
  raycastFromLook,
} from "../packages/bot/src/raycast"
import { World } from "../packages/bot/src/world"
import { BlockStates } from "@dripleaf/registry"

const AIR = 0
const STONE = 1
const SHORT_GRASS = 2363
const OAK_SLAB_TOP = 15178
const OAK_SLAB_BOTTOM = 15180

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

describe("outline shapes", () => {
  test("stone is a full cube, air is empty", () => {
    expect(BlockStates.byId[STONE]?.outlineBoxes).toEqual([{ minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 }])
    expect(BlockStates.byId[AIR]?.outlineBoxes).toHaveLength(0)
  })

  test("grass has an outline but no collision", () => {
    expect(BlockStates.byId[SHORT_GRASS]?.collisionBoxes).toHaveLength(0)
    expect(BlockStates.byId[SHORT_GRASS]?.outlineBoxes.length).toBeGreaterThan(0)
  })

  test("slab outline only covers the slab half", () => {
    expect(BlockStates.byId[OAK_SLAB_BOTTOM]?.outlineBoxes).toEqual([
      { minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 0.5, maxZ: 1 },
    ])
    expect(BlockStates.byId[OAK_SLAB_TOP]?.outlineBoxes).toEqual([
      { minX: 0, minY: 0.5, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 },
    ])
  })
})

describe("raycast", () => {
  test("hits the south face along -z", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const hit = raycast(world, { x: 0.5, y: 0.5, z: 4.5 }, { x: 0, y: 0, z: -1 }, 10)
    expect(hit).not.toBeNull()
    expect(hit!.position).toEqual({ x: 0, y: 0, z: 0 })
    expect(hit!.face).toBe(3)
    expect(hit!.point).toEqual({ x: 0.5, y: 0.5, z: 1 })
    expect(hit!.distance).toBeCloseTo(3.5)
  })

  test("hits the east face along -x", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const hit = raycast(world, { x: 4.5, y: 0.5, z: 0.5 }, { x: -1, y: 0, z: 0 }, 10)
    expect(hit!.face).toBe(5)
    expect(hit!.point).toEqual({ x: 1, y: 0.5, z: 0.5 })
    expect(hit!.distance).toBeCloseTo(3.5)
  })

  test("hits the up face from above", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const hit = raycast(world, { x: 0.5, y: 4.5, z: 0.5 }, { x: 0, y: -1, z: 0 }, 10)
    expect(hit!.face).toBe(1)
    expect(hit!.point).toEqual({ x: 0.5, y: 1, z: 0.5 })
    expect(hit!.distance).toBeCloseTo(3.5)
  })

  test("hits the down face from below", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const hit = raycast(world, { x: 0.5, y: -4.5, z: 0.5 }, { x: 0, y: 1, z: 0 }, 10)
    expect(hit!.face).toBe(0)
    expect(hit!.point).toEqual({ x: 0.5, y: 0, z: 0.5 })
  })

  test("returns the nearest block", () => {
    const world = testWorld([
      [0, 0, 0, STONE],
      [0, 0, 2, STONE],
    ])
    const hit = raycast(world, { x: 0.5, y: 0.5, z: 4.5 }, { x: 0, y: 0, z: -1 }, 10)
    expect(hit!.position).toEqual({ x: 0, y: 0, z: 2 })
  })

  test("misses when out of reach", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    expect(raycast(world, { x: 0.5, y: 0.5, z: 4.5 }, { x: 0, y: 0, z: -1 }, 2)).toBeNull()
  })

  test("misses when aimed away", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    expect(raycast(world, { x: 0.5, y: 0.5, z: 4.5 }, { x: 0, y: 0, z: 1 }, 10)).toBeNull()
  })

  test("misses over a bottom slab", () => {
    const world = testWorld([[0, 0, 0, OAK_SLAB_BOTTOM]])
    expect(raycast(world, { x: 0.5, y: 0.75, z: 4.5 }, { x: 0, y: 0, z: -1 }, 10)).toBeNull()
    const hit = raycast(world, { x: 0.5, y: 0.25, z: 4.5 }, { x: 0, y: 0, z: -1 }, 10)
    expect(hit!.point).toEqual({ x: 0.5, y: 0.25, z: 1 })
  })

  test("hits the side of a top slab", () => {
    const world = testWorld([[0, 0, 0, OAK_SLAB_TOP]])
    const hit = raycast(world, { x: 0.5, y: 0.75, z: 4.5 }, { x: 0, y: 0, z: -1 }, 10)
    expect(hit!.face).toBe(3)
    expect(hit!.point).toEqual({ x: 0.5, y: 0.75, z: 1 })
  })

  test("does not hit unloaded chunks", () => {
    const world = testWorld()
    world.chunks.delete("0,0")
    expect(raycast(world, { x: 0.5, y: 0.5, z: 4.5 }, { x: 0, y: 0, z: -1 }, 10)).toBeNull()
  })
})

describe("raycastFromLook", () => {
  test("straight down with pitch 90", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const hit = raycastFromLook(world, { x: 0.5, y: 3.5, z: 0.5 }, 0, 90, 5)
    expect(hit!.face).toBe(1)
    expect(hit!.point.x).toBeCloseTo(0.5)
    expect(hit!.point.y).toBeCloseTo(1)
    expect(hit!.point.z).toBeCloseTo(0.5)
    expect(hit!.distance).toBeCloseTo(2.5)
  })

  test("yaw 0 looks toward +z", () => {
    const world = testWorld([[0, 0, 3, STONE]])
    const hit = raycastFromLook(world, { x: 0.5, y: 0.5, z: 0.5 }, 0, 0, 5)
    expect(hit!.position).toEqual({ x: 0, y: 0, z: 3 })
    expect(hit!.face).toBe(2)
  })

  test("yaw 90 looks toward -x", () => {
    const world = testWorld([[-3, 0, 0, STONE]])
    const hit = raycastFromLook(world, { x: 0.5, y: 0.5, z: 0.5 }, 90, 0, 5)
    expect(hit!.position).toEqual({ x: -3, y: 0, z: 0 })
    expect(hit!.face).toBe(5)
  })
})

describe("placement helpers", () => {
  test("top face places above the block", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const hit = raycast(world, { x: 0.5, y: 3.5, z: 0.5 }, { x: 0, y: -1, z: 0 }, 5)!
    expect(placementPosition(hit)).toEqual({ x: 0, y: 1, z: 0 })
    expect(canPlaceAt(world, hit)).toBe(true)
  })

  test("side faces place against the block", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const north = raycast(world, { x: 0.5, y: 0.5, z: -4.5 }, { x: 0, y: 0, z: 1 }, 10)!
    expect(north.face).toBe(2)
    expect(placementPosition(north)).toEqual({ x: 0, y: 0, z: -1 })

    const west = raycast(world, { x: -4.5, y: 0.5, z: 0.5 }, { x: 1, y: 0, z: 0 }, 10)!
    expect(west.face).toBe(4)
    expect(placementPosition(west)).toEqual({ x: -1, y: 0, z: 0 })
  })

  test("canPlaceAt rejects occupied blocks", () => {
    const world = testWorld([[0, 1, 0, STONE]])
    const hit = { position: { x: 0, y: 0, z: 0 }, face: 1 as const, point: { x: 0.5, y: 1, z: 0.5 }, distance: 1 }
    expect(placementPosition(hit)).toEqual({ x: 0, y: 1, z: 0 })
    expect(canPlaceAt(world, hit)).toBe(false)
  })

  test("builds the block place payload with a block-local cursor", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const hit = raycast(world, { x: 0.25, y: 2.5, z: 0.5 }, { x: 0, y: -1, z: 0 }, 5)!
    const payload = buildBlockPlacePayload(hit, 0, 7)
    expect(payload.hand).toBe(0)
    expect(payload.location).toEqual({ x: 0, y: 0, z: 0 })
    expect(payload.direction).toBe(1)
    expect(payload.cursorX).toBeCloseTo(0.25)
    expect(payload.cursorY).toBeCloseTo(1)
    expect(payload.cursorZ).toBeCloseTo(0.5)
    expect(payload.sequence).toBe(7)
    expect(payload.insideBlock).toBe(false)
  })
})
