import { describe, expect, test } from "bun:test"
import { Chunk, Physics, World, defaultControls } from "dripleaf"
import { BlockStates } from "@dripleaf/registry"

const AIR = 0
const STONE = 1
const OAK_SLAB_TOP = 15178
const OAK_SLAB_BOTTOM = 15180
const OAK_SLAB_DOUBLE = 15182
const OAK_STAIRS = 5473
const OAK_FENCE = 8635
const OAK_FENCE_POST = 8666
const WHITE_CARPET = 14743
const SNOW_LAYER_1 = 8589
const SNOW_LAYER_8 = 8596

describe("block collision shapes", () => {
  test("air has no boxes", () => {
    expect(BlockStates.byId[AIR]?.collisionBoxes).toHaveLength(0)
  })

  test("stone is a full cube", () => {
    expect(BlockStates.byId[STONE]?.collisionBoxes).toEqual([{ minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 }])
  })

  test("slab variants", () => {
    expect(BlockStates.byId[OAK_SLAB_BOTTOM]?.collisionBoxes).toEqual([
      { minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 0.5, maxZ: 1 },
    ])
    expect(BlockStates.byId[OAK_SLAB_TOP]?.collisionBoxes).toEqual([
      { minX: 0, minY: 0.5, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 },
    ])
    expect(BlockStates.byId[OAK_SLAB_DOUBLE]?.collisionBoxes).toEqual([
      { minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 },
    ])
  })

  test("stairs are two boxes", () => {
    const boxes = BlockStates.byId[OAK_STAIRS]?.collisionBoxes
    expect(boxes).toHaveLength(2)
    expect(boxes).toContainEqual({ minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 0.5, maxZ: 1 })
    expect(boxes).toContainEqual({ minX: 0, minY: 0.5, minZ: 0, maxX: 1, maxY: 1, maxZ: 0.5 })
  })

  test("fence is thin and taller than a block", () => {
    const boxes = BlockStates.byId[OAK_FENCE]!.collisionBoxes
    expect(boxes.length).toBeGreaterThan(1)
    for (const box of boxes) expect(box.maxY).toBe(1.5)
  })

  test("carpet and snow layers use partial heights", () => {
    expect(BlockStates.byId[WHITE_CARPET]?.collisionBoxes[0].maxY).toBe(0.0625)
    expect(BlockStates.byId[SNOW_LAYER_1]?.collisionBoxes).toHaveLength(0)
    expect(BlockStates.byId[SNOW_LAYER_8]?.collisionBoxes[0].maxY).toBe(0.875)
  })
})

function testWorld(): World {
  const world = new World()
  world.chunks.set("0,0", new Chunk(0, 0, [], world.minY, world.height))
  return world
}

describe("physics collision resolution", () => {
  test("lands on a bottom slab at its top surface", () => {
    const world = testWorld()
    world.setBlockState(0, 0, 0, OAK_SLAB_BOTTOM)
    const physics = new Physics(world)
    physics.teleport({ x: 0.5, y: 2, z: 0.5 })

    for (let i = 0; i < 40; i++) physics.tick(defaultControls())

    expect(physics.position.y).toBeCloseTo(0.5)
    expect(physics.onGround).toBe(true)
  })

  test("lands on the 1.5-high top of a fence post", () => {
    const world = testWorld()
    world.setBlockState(0, 0, 0, OAK_FENCE_POST)
    const physics = new Physics(world)
    physics.teleport({ x: 0.5, y: 5, z: 0.5 })

    for (let i = 0; i < 80; i++) physics.tick(defaultControls())

    expect(physics.position.y).toBeCloseTo(1.5)
    expect(physics.onGround).toBe(true)
  })

  test("stops horizontally against a fence post", () => {
    const world = testWorld()
    world.setBlockState(0, -1, 0, STONE)
    world.setBlockState(1, 0, 0, OAK_FENCE_POST)
    const physics = new Physics(world)
    physics.teleport({ x: 0.5, y: 0, z: 0.5 })
    physics.velocity.x = 5

    physics.tick(defaultControls())

    expect(physics.position.x).toBeCloseTo(1.375 - 0.3, 3)
    expect(physics.velocity.x).toBe(0)
    expect(physics.horizontalCollision).toBe(true)
  })

  test("walks along carpet without being blocked by the next carpet", () => {
    const world = testWorld()
    world.setBlockState(0, 0, 0, WHITE_CARPET)
    world.setBlockState(1, 0, 0, WHITE_CARPET)
    const physics = new Physics(world)
    physics.teleport({ x: 0.5, y: 0.0625, z: 0.5 })
    physics.velocity.x = 0.15

    physics.tick(defaultControls())

    expect(physics.position.x).toBeGreaterThan(0.5)
    expect(physics.position.y).toBeCloseTo(0.0625)
    expect(physics.horizontalCollision).toBe(false)
  })
})
