import { describe, expect, test } from "bun:test"
import { computeMovementModifiers, DEFAULT_MOVEMENT_MODIFIERS } from "../packages/bot/src/effects"
import { fluidAt, fluidHeightAt, fluidFromBlock, isLava, isWater } from "../packages/bot/src/fluids"
import { defaultControls, Physics, type Controls } from "../packages/bot/src/physics"
import { Chunk } from "../packages/bot/src/chunk"
import { World } from "../packages/bot/src/world"

const AIR = 0
const STONE = 1
const WATER = 89
const WATER_FLOW_4 = 93
const WATER_FALLING = 97
const LAVA = 105

function fakeWorld(blocks: Record<string, string>): World {
  return {
    getBlock(x: number, y: number, z: number) {
      const name = blocks[`${x},${y},${z}`]
      if (!name) return null
      return { x, y, z, stateId: name === "stone" ? STONE : AIR, name, solid: name === "stone" }
    },
  } as unknown as World
}

function testWorld(blocks: [number, number, number, number][] = []): World {
  const world = new World()
  world.chunks.set("0,0", new Chunk(0, 0, [], world.minY, world.height))
  for (const [x, y, z, stateId] of blocks) world.setBlockState(x, y, z, stateId)
  return world
}

function controls(overrides: Partial<Controls> = {}): Controls {
  return { ...defaultControls(), ...overrides }
}

describe("fluid detection", () => {
  test("water, waterlogged blocks and aquatic plants count as water", () => {
    expect(isWater(fluidFromBlock({ name: "water", stateId: WATER }))).toBe(true)
    expect(isWater(fluidFromBlock({ name: "minecraft:water", stateId: WATER }))).toBe(true)
    expect(isWater(fluidFromBlock({ name: "oak_slab[waterlogged=true]", stateId: 0 }))).toBe(true)
    expect(isWater(fluidFromBlock({ name: "seagrass", stateId: 0 }))).toBe(true)
    expect(isWater(fluidFromBlock({ name: "oak_slab[waterlogged=false]", stateId: 0 }))).toBe(false)
  })

  test("lava is its own fluid", () => {
    expect(isLava(fluidFromBlock({ name: "lava", stateId: LAVA }))).toBe(true)
    expect(isWater(fluidFromBlock({ name: "lava", stateId: LAVA }))).toBe(false)
  })

  test("fluid height follows the water level", () => {
    expect(fluidHeightAt(testWorld([[0, 0, 0, WATER]]), 0, 0, 0)).toBeCloseTo(8 / 9)
    expect(fluidHeightAt(testWorld([[0, 0, 0, WATER_FLOW_4]]), 0, 0, 0)).toBeCloseTo(4 / 9)
    expect(fluidHeightAt(testWorld([[0, 0, 0, WATER_FALLING]]), 0, 0, 0)).toBe(1)
    expect(fluidHeightAt(testWorld([[0, 0, 0, STONE]]), 0, 0, 0)).toBe(0)
  })

  test("reads blocks by name from the world", () => {
    const world = fakeWorld({ "1,2,3": "water", "4,5,6": "lava" })
    expect(fluidAt(world, 1, 2, 3).kind).toBe("water")
    expect(fluidAt(world, 4, 5, 6).kind).toBe("lava")
    expect(fluidAt(world, 9, 9, 9).kind).toBe("empty")
  })
})

describe("effect modifiers", () => {
  test("defaults to normal movement", () => {
    expect(computeMovementModifiers()).toEqual(DEFAULT_MOVEMENT_MODIFIERS)
  })

  test("speed and slowness adjust the walk speed", () => {
    expect(computeMovementModifiers({ speed: 0 }).speedMultiplier).toBeCloseTo(1.2)
    expect(computeMovementModifiers({ slowness: 0 }).speedMultiplier).toBeCloseTo(0.85)
    expect(computeMovementModifiers({ speed: 0, slowness: 0 }).speedMultiplier).toBeCloseTo(1.02)
  })

  test("jump boost adds 0.1 per level", () => {
    expect(computeMovementModifiers({ jumpBoost: 0 }).jumpBoost).toBeCloseTo(0.1)
    expect(computeMovementModifiers({ jumpBoost: 1 }).jumpBoost).toBeCloseTo(0.2)
    expect(computeMovementModifiers().jumpBoost).toBe(0)
  })

  test("slow falling, levitation and water effects", () => {
    expect(computeMovementModifiers({ slowFalling: true }).gravity).toBeCloseTo(0.01)
    expect(computeMovementModifiers({ levitation: 2 }).levitation).toBe(3)
    expect(computeMovementModifiers({ dolphinsGrace: true }).dolphinsGrace).toBe(true)
    expect(computeMovementModifiers({ depthStrider: 1 }).waterEfficiency).toBeCloseTo(1 / 3)
    expect(computeMovementModifiers({ depthStrider: 5 }).waterEfficiency).toBe(1)
  })
})

describe("fluid physics", () => {
  test("water slows falling compared to air", () => {
    const water = new Physics(
      testWorld([
        [0, 0, 0, WATER],
        [0, 1, 0, WATER],
        [0, 2, 0, WATER],
      ]),
    )
    water.teleport({ x: 0.5, y: 0.5, z: 0.5 })
    water.tick(controls())

    const air = new Physics(testWorld())
    air.teleport({ x: 0.5, y: 10.5, z: 0.5 })
    air.tick(controls())

    expect(water.inWater).toBe(true)
    expect(water.velocity.y).toBeGreaterThan(-0.02)
    expect(water.velocity.y).toBeGreaterThan(air.velocity.y)
  })

  test("holding jump swims upward in water", () => {
    const physics = new Physics(
      testWorld([
        [0, 0, 0, WATER],
        [0, 1, 0, WATER],
        [0, 2, 0, WATER],
      ]),
    )
    physics.teleport({ x: 0.5, y: 0.5, z: 0.5 })

    for (let i = 0; i < 5; i++) physics.tick(controls({ jump: true }))

    expect(physics.position.y).toBeGreaterThan(0.5)
  })

  test("lava is slower and drags you down", () => {
    const physics = new Physics(
      testWorld([
        [0, 0, 0, LAVA],
        [0, 1, 0, LAVA],
        [0, 2, 0, LAVA],
      ]),
    )
    physics.teleport({ x: 0.5, y: 0.5, z: 0.5 })
    physics.tick(controls())

    expect(physics.inLava).toBe(true)
    expect(physics.velocity.y).toBeCloseTo(-0.02, 3)
  })
})

describe("effect physics", () => {
  test("slow falling makes you fall slower", () => {
    const physics = new Physics(testWorld())
    physics.teleport({ x: 0.5, y: 10.5, z: 0.5 })
    physics.modifiers = computeMovementModifiers({ slowFalling: true })

    physics.tick(controls())

    expect(physics.velocity.y).toBeCloseTo(-0.01, 3)
  })

  test("levitation lifts you off the ground", () => {
    const physics = new Physics(testWorld([[0, -1, 0, STONE]]))
    physics.teleport({ x: 0.5, y: 0, z: 0.5 })
    physics.modifiers = computeMovementModifiers({ levitation: 0 })

    for (let i = 0; i < 3; i++) physics.tick(controls())

    expect(physics.position.y).toBeGreaterThan(0)
    expect(physics.velocity.y).toBeGreaterThan(0)
  })

  test("speed modifies horizontal movement", () => {
    const slow = new Physics(testWorld([[0, -1, 0, STONE]]))
    slow.teleport({ x: 0.5, y: 0, z: 0.5 })
    const fast = new Physics(testWorld([[0, -1, 0, STONE]]))
    fast.teleport({ x: 0.5, y: 0, z: 0.5 })
    fast.modifiers = computeMovementModifiers({ speed: 2 })

    for (let i = 0; i < 20; i++) {
      slow.tick(controls({ forward: true }))
      fast.tick(controls({ forward: true }))
    }

    expect(fast.velocity.z).toBeGreaterThan(slow.velocity.z)
    expect(fast.position.z).toBeGreaterThan(slow.position.z)
  })

  test("landing after a long fall reports fall damage", () => {
    const physics = new Physics(testWorld([[0, -1, 0, STONE]]))
    physics.teleport({ x: 0.5, y: 6, z: 0.5 })

    let damage = 0
    for (let i = 0; i < 60; i++) {
      physics.tick(controls())
      if (physics.onGround) {
        damage = physics.fallDamage
        break
      }
    }

    expect(damage).toBeGreaterThan(0)
  })

  test("knockback is added directly to velocity", () => {
    const physics = new Physics(testWorld())
    physics.onGround = true

    physics.applyKnockback(0.4, 0.3, -0.2)

    expect(physics.velocity).toEqual({ x: 0.4, y: 0.3, z: -0.2 })
    expect(physics.onGround).toBe(false)
  })
})
