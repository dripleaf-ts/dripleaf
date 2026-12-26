import { describe, expect, test } from "bun:test"
import { Chunk } from "../packages/bot/src/chunk"
import { fluidAt } from "../packages/bot/src/fluids"
import { defaultControls, Physics, type Controls } from "../packages/bot/src/physics"
import {
  applyBoatBubbleColumn,
  applyVehicleMovement,
  blockVehicleAgainstEntities,
  BOAT_HEIGHT,
  damageBoat,
  defaultVehicleControls,
  MINECART_HEIGHT,
  MINECART_WIDTH,
  pushEntitiesWithVehicle,
  railUnder,
  relativeToWorld,
  rideHeight,
  riderPosition,
  tickBoat,
  tickBoatTimers,
  tickMinecart,
  vehicleInputDirection,
  worldToRelative,
  type Boat,
  type Minecart,
  type Vehicle,
} from "../packages/bot/src/ride"
import { World } from "../packages/bot/src/world"

const STONE = 1
const WATER_SOURCE = 89
const WATER_FLOW_4 = 93
const WATER_FALLING = 97
const LADDER = 7310
const LADDER_NORTH = 7308
const OAK_TRAPDOOR_OPEN_NORTH = 8793
const OAK_SLAB_BOTTOM = 15180
const SPRUCE_SLAB_BOTTOM_WATERLOGGED = 15185
const LAVA_SOURCE = 105
const LAVA_FLOW_7 = 112
const BUBBLE_COLUMN_DOWN = 18651
const BUBBLE_COLUMN_UP = 18652
const RAIL_NORTH_SOUTH = 7316
const RAIL_EAST_WEST = 7318
const RAIL_ASCENDING_EAST = 7320
const POWERED_RAIL_EAST_WEST = 2305
const POWERED_RAIL_EAST_WEST_OFF = 2317
const DETECTOR_RAIL_EAST_WEST = 2341

function testWorld(blocks: [number, number, number, number][] = []): World {
  const world = new World()
  world.chunks.set("0,0", new Chunk(0, 0, [], world.minY, world.height))
  for (const [x, y, z, stateId] of blocks) world.setBlockState(x, y, z, stateId)
  return world
}

function controls(overrides: Partial<Controls> = {}): Controls {
  return { ...defaultControls(), ...overrides }
}

function nameOnlyWorld(names: Record<string, string>): World {
  return {
    blockAt(x: number, y: number, z: number) {
      const name = names[`${x},${y},${z}`]
      if (!name) return null
      return { x, y, z, stateId: 0, name, solid: false, properties: {} }
    },
  } as unknown as World
}

function floor(x: number, z: number, stateId = STONE): [number, number, number, number] {
  return [x, -1, z, stateId]
}

describe("climbables", () => {
  test("ladders are detected at the feet and lift you while jumping", () => {
    const world = testWorld([
      [0, 1, 0, LADDER],
      [0, 2, 0, LADDER],
      [0, 3, 0, LADDER],
      [0, 4, 0, LADDER],
    ])
    const physics = new Physics(world)
    physics.teleport({ x: 0.5, y: 1, z: 0.5 })

    physics.tick(controls({ jump: true }))
    expect(physics.onClimbable).toBe(true)
    expect(physics.velocity.y).toBeGreaterThan(0.1)
    expect(physics.position.y).toBeGreaterThan(1)
  })

  test("climbing caps horizontal speed and descent", () => {
    const world = testWorld([
      [0, 0, 0, LADDER],
      [0, -1, 0, LADDER],
    ])
    const physics = new Physics(world)
    physics.teleport({ x: 0.5, y: 0, z: 0.5 })
    physics.velocity = { x: 1, y: 0, z: -1 }

    physics.tick(controls({ forward: true }))

    expect(Math.abs(physics.velocity.x)).toBeLessThanOrEqual(0.15 + 1e-9)
    expect(Math.abs(physics.velocity.z)).toBeLessThanOrEqual(0.15 + 1e-9)

    const descending = new Physics(
      testWorld([
        [0, 0, 0, LADDER],
        [0, -1, 0, LADDER],
        [0, -2, 0, LADDER],
        [0, -3, 0, LADDER],
      ]),
    )
    descending.teleport({ x: 0.5, y: 0, z: 0.5 })
    for (let i = 0; i < 5; i++) descending.tick(controls())
    expect(descending.velocity.y).toBeGreaterThanOrEqual(-0.15 - 1e-9)
    expect(descending.position.y).toBeLessThan(0)
  })

  test("sneaking holds still on a ladder but not on scaffolding", () => {
    const ladder = new Physics(
      testWorld([
        [0, 0, 0, LADDER],
        [0, -1, 0, LADDER],
      ]),
    )
    ladder.teleport({ x: 0.5, y: 0, z: 0.5 })
    ladder.velocity.y = -0.1
    ladder.tick(controls({ sneak: true }))
    expect(ladder.position.y).toBe(0)

    const scaffold = new Physics(nameOnlyWorld({ "0,1,0": "scaffolding" }))
    scaffold.teleport({ x: 0.5, y: 1, z: 0.5 })
    scaffold.velocity.y = -0.1
    scaffold.tick(controls({ sneak: true }))
    expect(scaffold.velocity.y).toBeLessThan(0)
  })

  test("elytra is cancelled when you touch a climbable", () => {
    const physics = new Physics(testWorld([[0, 0, 0, LADDER]]))
    physics.teleport({ x: 0.5, y: 0, z: 0.5 })
    physics.fallFlying = true
    physics.tick(controls())
    expect(physics.fallFlying).toBe(false)
  })

  test("an open trapdoor above a matching ladder is climbable", () => {
    const physics = new Physics(
      testWorld([
        [0, 0, 0, LADDER_NORTH],
        [0, 1, 0, OAK_TRAPDOOR_OPEN_NORTH],
        [0, 2, 0, OAK_TRAPDOOR_OPEN_NORTH],
      ]),
    )
    physics.teleport({ x: 0.5, y: 1, z: 0.5 })

    physics.tick(controls({ jump: true }))

    expect(physics.onClimbable).toBe(true)
    expect(physics.velocity.y).toBeGreaterThan(0.1)
    expect(physics.position.y).toBeGreaterThan(1)
  })

  test("a trapdoor without a matching ladder underneath is not climbable", () => {
    const noLadder = new Physics(testWorld([[0, 1, 0, OAK_TRAPDOOR_OPEN_NORTH]]))
    noLadder.teleport({ x: 0.5, y: 1, z: 0.5 })
    noLadder.tick(controls())
    expect(noLadder.onClimbable).toBe(false)

    const wrongFacing = new Physics(
      testWorld([
        [0, 0, 0, LADDER],
        [0, 1, 0, OAK_TRAPDOOR_OPEN_NORTH],
      ]),
    )
    wrongFacing.teleport({ x: 0.5, y: 1, z: 0.5 })
    wrongFacing.tick(controls())
    expect(wrongFacing.onClimbable).toBe(false)
  })
})

describe("bubble columns", () => {
  test("upward columns push you up", () => {
    const physics = new Physics(testWorld([[0, 0, 0, BUBBLE_COLUMN_UP]]))
    physics.teleport({ x: 0.5, y: 0, z: 0.5 })

    physics.tick(controls())

    expect(physics.velocity.y).toBeGreaterThan(0.05)
  })

  test("downward columns pull you down and cap the speed", () => {
    const physics = new Physics(testWorld([[0, 0, 0, BUBBLE_COLUMN_DOWN]]))
    physics.teleport({ x: 0.5, y: 0, z: 0.5 })

    physics.tick(controls())

    expect(physics.velocity.y).toBeLessThan(-0.02)
    expect(physics.velocity.y).toBeGreaterThanOrEqual(-0.9)
  })

  test("a column with a block above it uses the slower rates", () => {
    const open = new Physics(testWorld([[0, 0, 0, BUBBLE_COLUMN_UP]]))
    open.teleport({ x: 0.5, y: 0, z: 0.5 })
    open.tick(controls())

    const covered = new Physics(
      testWorld([
        [0, 0, 0, BUBBLE_COLUMN_UP],
        [0, 1, 0, STONE],
      ]),
    )
    covered.teleport({ x: 0.5, y: 0, z: 0.5 })
    covered.tick(controls())

    expect(covered.velocity.y).toBeGreaterThan(0)
    expect(covered.velocity.y).toBeLessThan(open.velocity.y)
  })
})

describe("flowing fluid currents", () => {
  test("water flows toward a lower neighbouring level", () => {
    const physics = new Physics(
      testWorld([
        [0, 0, 0, WATER_SOURCE],
        [1, 0, 0, WATER_FLOW_4],
      ]),
    )
    physics.teleport({ x: 0.5, y: 0, z: 0.5 })

    physics.tick(controls())

    expect(physics.velocity.x).toBeGreaterThan(0)
    expect(physics.position.x).toBeGreaterThan(0.5)
  })

  test("fast lava pushes harder than overworld lava", () => {
    const blocks: [number, number, number, number][] = [
      [0, 0, 0, LAVA_SOURCE],
      [1, 0, 0, LAVA_FLOW_7],
    ]
    const overworld = new Physics(testWorld(blocks))
    overworld.teleport({ x: 0.5, y: 0.5, z: 0.5 })

    overworld.velocity.x = 0.1
    overworld.tick(controls())

    const nether = new Physics(testWorld(blocks), { fastLava: true })
    nether.teleport({ x: 0.5, y: 0.5, z: 0.5 })
    nether.velocity.x = 0.1
    nether.tick(controls())

    expect(nether.inLava).toBe(true)
    expect(nether.velocity.x).toBeGreaterThan(overworld.velocity.x)
    expect(nether.velocity.x).toBeGreaterThan(0)
  })

  test("waterlogged blocks count as water for physics", () => {
    const wet = new Physics(testWorld([[0, 0, 0, SPRUCE_SLAB_BOTTOM_WATERLOGGED]]))
    wet.teleport({ x: 0.5, y: 0.4, z: 0.5 })
    expect(wet.inWater).toBe(true)
    expect(wet.waterHeight).toBeCloseTo(8 / 9 - 0.4, 5)

    const dry = new Physics(testWorld([[0, 0, 0, OAK_SLAB_BOTTOM]]))
    dry.teleport({ x: 0.5, y: 0.4, z: 0.5 })
    expect(dry.inWater).toBe(false)
  })

  test("fluid checks exclude exact face contact on every axis", () => {
    for (const block of [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ] as const) {
      const physics = new Physics(testWorld([[...block, WATER_SOURCE]]))
      physics.teleport({ x: block[0] === 1 ? 0.7 : 0.5, y: block[1] === 1 ? -0.8 : 0, z: block[2] === 1 ? 0.7 : 0.5 })
      expect(physics.inWater).toBe(false)
    }
  })

  test("a fluid surface touching the player's feet is not overlap", () => {
    const physics = new Physics(testWorld([[0, 0, 0, WATER_SOURCE]]))
    physics.teleport({ x: 0.5, y: 8 / 9, z: 0.5 })
    expect(physics.inWater).toBe(false)
  })
})

describe("elytra", () => {
  test("gliding falls much slower than free fall", () => {
    const glider = new Physics(testWorld())
    glider.teleport({ x: 0.5, y: 40, z: 0.5 })
    glider.startFallFlying()
    glider.pitch = 0

    const faller = new Physics(testWorld())
    faller.teleport({ x: 0.5, y: 40, z: 0.5 })

    for (let i = 0; i < 10; i++) {
      glider.tick(controls())
      faller.tick(controls())
    }

    expect(glider.fallFlying).toBe(true)
    expect(glider.velocity.y).toBeGreaterThan(faller.velocity.y)
  })

  test("pitching down trades height for speed", () => {
    const level = new Physics(testWorld())
    level.teleport({ x: 0.5, y: 40, z: 0.5 })
    level.startFallFlying()
    level.pitch = 0
    level.velocity = { x: 0, y: 0, z: 0.3 }

    const dive = new Physics(testWorld())
    dive.teleport({ x: 0.5, y: 40, z: 0.5 })
    dive.startFallFlying()
    dive.pitch = 40
    dive.yaw = 0
    dive.velocity = { x: 0, y: 0, z: 0.3 }

    for (let i = 0; i < 10; i++) {
      level.tick(controls())
      dive.tick(controls())
    }

    expect(Math.hypot(dive.velocity.x, dive.velocity.z)).toBeGreaterThan(Math.hypot(level.velocity.x, level.velocity.z))
  })

  test("firework boost pushes along the look direction", () => {
    const physics = new Physics(testWorld())
    physics.yaw = 0
    physics.pitch = 0
    physics.applyFireworkBoost()
    expect(physics.velocity.z).toBeCloseTo(0.85, 5)
  })

  test("starting gliding needs to be airborne", () => {
    const physics = new Physics(testWorld([[0, -1, 0, STONE]]))
    physics.teleport({ x: 0.5, y: 0, z: 0.5 })
    physics.tick(controls())
    expect(physics.onGround).toBe(true)
    expect(physics.startFallFlying()).toBe(false)
  })
})

describe("step up", () => {
  function walkIntoSlab(stepHeight: number): Physics {
    const blocks: [number, number, number, number][] = []
    for (let z = 0; z <= 6; z++) blocks.push(floor(0, z))
    blocks.push([0, 0, 1, OAK_SLAB_BOTTOM])
    const physics = new Physics(testWorld(blocks))
    physics.stepHeight = stepHeight
    physics.teleport({ x: 0.5, y: 0, z: 0.5 })
    for (let i = 0; i < 8; i++) physics.tick(controls({ forward: true }))
    return physics
  }

  test("auto-steps a slab when stepHeight allows it", () => {
    const physics = walkIntoSlab(0.6)
    expect(physics.position.y).toBeCloseTo(0.5, 2)
    expect(physics.position.z).toBeGreaterThan(1)
  })

  test("does nothing when stepHeight is zero", () => {
    const physics = walkIntoSlab(0)
    expect(physics.position.y).toBeCloseTo(0, 5)
    expect(physics.position.z).toBeLessThan(1)
  })
})

describe("vehicles", () => {
  function vehicle(): Vehicle {
    return {
      position: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      onGround: true,
    }
  }

  test("forward input moves along the vehicle yaw", () => {
    const boat = vehicle()
    applyVehicleMovement(boat, { ...defaultVehicleControls(), forward: true })
    expect(boat.velocity.z).toBeGreaterThan(0)
    expect(boat.position.z).toBeGreaterThan(0)

    boat.yaw = 90
    const direction = vehicleInputDirection(boat, { ...defaultVehicleControls(), forward: true })
    expect(direction.x).toBeCloseTo(-1, 5)
    expect(direction.z).toBeCloseTo(0, 5)
  })

  test("releasing the controls slows the vehicle down", () => {
    const boat = vehicle()
    for (let i = 0; i < 10; i++) applyVehicleMovement(boat, { ...defaultVehicleControls(), forward: true })
    const speed = Math.abs(boat.velocity.z)
    for (let i = 0; i < 5; i++) applyVehicleMovement(boat, defaultVehicleControls())
    expect(Math.abs(boat.velocity.z)).toBeLessThan(speed)
  })

  test("left/right steering changes the yaw", () => {
    const boat = vehicle()
    applyVehicleMovement(boat, { ...defaultVehicleControls(), left: true }, { turnSpeed: 5 })
    expect(boat.yaw).toBe(5)
  })

  test("relative and world helpers round-trip", () => {
    const boat = vehicle()
    boat.yaw = 35
    const local = { x: 0.4, y: 1.2, z: -0.8 }
    const back = worldToRelative(boat, relativeToWorld(boat, local))
    expect(back.x).toBeCloseTo(local.x, 10)
    expect(back.y).toBeCloseTo(local.y, 10)
    expect(back.z).toBeCloseTo(local.z, 10)
  })

  test("rider position is offset in vehicle-local space", () => {
    const boat = vehicle()
    boat.yaw = 90
    boat.position = { x: 10, y: 64, z: -3 }
    const rider = riderPosition(boat, { x: 0, y: 0.4, z: 0 })
    expect(rider.x).toBeCloseTo(10, 5)
    expect(rider.y).toBeCloseTo(64.4, 5)
    expect(rider.z).toBeCloseTo(-3, 5)
  })

  function floorWorld(extra: [number, number, number, number][] = []): World {
    const blocks: [number, number, number, number][] = []
    for (let x = -2; x <= 2; x++) {
      for (let z = -2; z <= 6; z++) blocks.push([x, -1, z, STONE])
    }
    return testWorld([...blocks, ...extra])
  }

  test("vehicles collide with walls instead of passing through", () => {
    const world = floorWorld([[0, 0, 2, STONE]])
    const cart: Vehicle = {
      position: { x: 0.5, y: 0, z: 0.5 },
      velocity: { x: 0, y: 0, z: 2 },
      yaw: 0,
      onGround: true,
    }

    applyVehicleMovement(cart, defaultVehicleControls(), {
      world,
      acceleration: 0,
      drag: 1,
      maxSpeed: 2,
      gravity: 0,
    })

    expect(cart.position.z).toBeCloseTo(1.51, 2)
    expect(cart.velocity.z).toBe(0)
    expect(cart.onGround).toBe(true)
  })

  test("vehicles fall onto the ground and stay there", () => {
    const world = floorWorld()
    const cart: Vehicle = {
      position: { x: 0.5, y: 3, z: 0.5 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      onGround: false,
    }

    for (let i = 0; i < 80; i++) applyVehicleMovement(cart, defaultVehicleControls(), { world })

    expect(cart.onGround).toBe(true)
    expect(cart.position.y).toBeCloseTo(0, 2)
  })

  test("vehicles can step onto a slab when stepHeight allows it", () => {
    const world = floorWorld([[0, 0, 1, OAK_SLAB_BOTTOM]])
    const cart: Vehicle = {
      position: { x: 0.5, y: 0, z: 0.5 },
      velocity: { x: 0, y: 0, z: 1 },
      yaw: 0,
      onGround: true,
    }

    applyVehicleMovement(cart, defaultVehicleControls(), {
      world,
      acceleration: 0,
      drag: 1,
      maxSpeed: 1,
      gravity: 0,
      stepHeight: 0.6,
    })

    expect(cart.position.y).toBeCloseTo(0.5, 2)
    expect(cart.position.z).toBeGreaterThan(1)
    expect(cart.onGround).toBe(true)
  })
})

describe("face-sturdy fluid flow", () => {
  test("falling water next to a sturdy face pushes you down", () => {
    const open = new Physics(testWorld([[0, 0, 0, WATER_FALLING]]))
    open.teleport({ x: 0.5, y: 0, z: 0.5 })
    open.tick(controls())

    const hugging = new Physics(
      testWorld([
        [0, 0, 0, WATER_FALLING],
        [1, 0, 0, STONE],
        [1, 1, 0, STONE],
      ]),
    )
    hugging.teleport({ x: 0.5, y: 0, z: 0.5 })
    hugging.tick(controls())

    expect(hugging.velocity.y).toBeLessThan(open.velocity.y - 0.002)
  })

  test("a partial face (bottom slab) is not sturdy", () => {
    const slab = new Physics(
      testWorld([
        [0, 0, 0, WATER_FALLING],
        [1, 0, 0, OAK_SLAB_BOTTOM],
        [1, 1, 0, OAK_SLAB_BOTTOM],
      ]),
    )
    slab.teleport({ x: 0.5, y: 0, z: 0.5 })
    slab.tick(controls())

    const open = new Physics(testWorld([[0, 0, 0, WATER_FALLING]]))
    open.teleport({ x: 0.5, y: 0, z: 0.5 })
    open.tick(controls())

    expect(slab.velocity.y).toBeCloseTo(open.velocity.y, 6)
  })

  test("a drop at the edge pulls water toward the lower neighbour", () => {
    const flat = new Physics(testWorld([[0, 0, 0, WATER_SOURCE]]))
    flat.teleport({ x: 0.5, y: 0, z: 0.5 })
    flat.tick(controls())

    const drop = new Physics(
      testWorld([
        [0, 0, 0, WATER_SOURCE],
        [1, -1, 0, WATER_SOURCE],
      ]),
    )
    drop.teleport({ x: 0.5, y: 0, z: 0.5 })
    drop.tick(controls())

    expect(drop.velocity.x).toBeGreaterThan(flat.velocity.x + 0.001)
  })
})

describe("waterlogged blocks", () => {
  test("the waterlogged state property is what makes a block watery", () => {
    const wet = testWorld([[0, 0, 0, SPRUCE_SLAB_BOTTOM_WATERLOGGED]])
    expect(fluidAt(wet, 0, 0, 0).waterlogged).toBe(true)
    expect(fluidAt(wet, 0, 0, 0).height).toBeCloseTo(8 / 9)

    const dry = testWorld([[0, 0, 0, OAK_SLAB_BOTTOM]])
    expect(fluidAt(dry, 0, 0, 0).kind).toBe("empty")
  })

  test("a dry slab only gets fluid height from the water beside it", () => {
    const world = testWorld([
      [0, 0, 0, OAK_SLAB_BOTTOM],
      [1, 0, 0, WATER_SOURCE],
    ])
    const physics = new Physics(world)

    physics.teleport({ x: 0.75, y: 0.4, z: 0.5 })

    expect(physics.inWater).toBe(true)

    expect(physics.waterHeight).toBeCloseTo(8 / 9 - 0.4, 5)
  })
})

describe("boats", () => {
  function boat(overrides: Partial<Boat> = {}): Boat {
    return {
      position: { x: 0.5, y: 0, z: 0.5 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      width: 1.375,
      height: BOAT_HEIGHT,
      onGround: false,
      ...overrides,
    }
  }

  function waterWorld(): World {
    const blocks: [number, number, number, number][] = []
    for (let y = 0; y <= 4; y++) {
      for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) blocks.push([x, y, z, WATER_SOURCE])
      }
    }
    return testWorld(blocks)
  }

  test("boats use vanilla dimensions and ride height", () => {
    const b = boat()
    expect(b.width).toBe(1.375)
    expect(b.height).toBe(0.5625)
    expect(rideHeight(b)).toBeCloseTo(0.5625 / 3, 6)
    const rider = riderPosition(b)
    expect(rider.y).toBeCloseTo(0.5625 / 3, 6)
  })

  test("a boat floats at the surface instead of falling through", () => {
    const world = waterWorld()
    const floating = boat({ position: { x: 0.5, y: 4.4, z: 0.5 }, velocity: { x: 0, y: -1, z: 0 } })
    for (let i = 0; i < 30; i++) tickBoat(floating, world, defaultVehicleControls())

    expect(floating.status).toBe("in_water")
    expect(floating.position.y).toBeGreaterThan(4)
    expect(Math.abs(floating.velocity.y)).toBeLessThan(0.05)

    const dry = boat({ position: { x: 0.5, y: 4.4, z: 0.5 }, velocity: { x: 0, y: -1, z: 0 } })
    for (let i = 0; i < 30; i++) tickBoat(dry, testWorld(), defaultVehicleControls())
    expect(dry.position.y).toBeLessThan(2)
  })

  test("boats collide with walls using their real width", () => {
    const blocks: [number, number, number, number][] = []
    for (let x = -2; x <= 2; x++) {
      for (let z = -2; z <= 4; z++) blocks.push([x, -1, z, STONE])
    }
    blocks.push([0, 0, 3, STONE])
    const world = testWorld(blocks)
    const b = boat({
      position: { x: 0.5, y: 0, z: 0.5 },
      velocity: { x: 0, y: 0, z: 3 },
      driven: false,
    })

    for (let i = 0; i < 10; i++) tickBoat(b, world, defaultVehicleControls())

    expect(b.velocity.z).toBe(0)
    expect(b.position.z).toBeCloseTo(3 - 1.375 / 2, 3)
  })

  test("boats push entities they run into", () => {
    const b = boat()
    const other = {
      id: 2,
      position: { x: 0.8, y: 0.2, z: 0.8 },
      width: 0.6,
      height: 1.8,
      velocity: { x: 0, y: 0, z: 0 },
    }

    pushEntitiesWithVehicle(b, [other], [1])

    expect(other.velocity.x).toBeGreaterThan(0)
    expect(other.velocity.z).toBeGreaterThan(0)
    expect(b.velocity.x).toBeLessThan(0)
    expect(b.velocity.z).toBeLessThan(0)
  })

  test("boat controls steer and accelerate", () => {
    const b = boat({ position: { x: 0.5, y: 0, z: 0.5 } })
    const world = testWorld([[0, -1, 0, STONE]])
    tickBoat(b, world, { ...defaultVehicleControls(), forward: true })
    expect(b.velocity.z).toBeGreaterThan(0)

    const turning = boat()
    tickBoat(turning, testWorld(), { ...defaultVehicleControls(), left: true })
    expect(turning.yaw).toBeLessThan(0)
  })
})

describe("minecarts", () => {
  function cart(overrides: Partial<Minecart> = {}): Minecart {
    return {
      position: { x: 0.5, y: 0.0625, z: 0.5 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      width: MINECART_WIDTH,
      height: MINECART_HEIGHT,
      onGround: true,
      ...overrides,
    }
  }

  test("a cart rolls straight along a north-south rail", () => {
    const blocks: [number, number, number, number][] = []
    for (let z = 0; z < 10; z++) blocks.push([0, 0, z, RAIL_NORTH_SOUTH])
    const world = testWorld(blocks)
    const minecart = cart({ velocity: { x: 0, y: 0, z: 0.2 } })

    for (let i = 0; i < 5; i++) tickMinecart(minecart, world)

    expect(minecart.onRail).toBe(true)
    expect(minecart.railKind).toBe("normal")
    expect(minecart.position.z).toBeGreaterThan(1.2)
    expect(minecart.position.y).toBeCloseTo(0.0625, 4)
    expect(minecart.velocity.x).toBeCloseTo(0, 6)
  })

  test("a cart climbs an ascending rail onto the flat run", () => {
    const world = testWorld([
      [0, 0, 0, RAIL_ASCENDING_EAST],
      [1, 1, 0, RAIL_EAST_WEST],
      [2, 1, 0, RAIL_EAST_WEST],
    ])
    const minecart = cart({
      position: { x: 0.5, y: 0.5625, z: 0.5 },
      velocity: { x: 0.2, y: 0, z: 0 },
    })

    for (let i = 0; i < 6; i++) tickMinecart(minecart, world)

    expect(minecart.position.x).toBeGreaterThan(1)
    expect(minecart.position.y).toBeCloseTo(1.0625, 1)
    expect(minecart.onRail).toBe(true)
  })

  test("powered rails accelerate up to the speed cap", () => {
    const blocks: [number, number, number, number][] = []
    for (let x = 0; x < 10; x++) blocks.push([x, 0, 0, POWERED_RAIL_EAST_WEST])
    const world = testWorld(blocks)

    const minecart = cart()
    tickMinecart(minecart, world, true)
    expect(minecart.velocity.x).toBeGreaterThan(0.05)

    for (let i = 0; i < 30; i++) tickMinecart(minecart, world, true)
    expect(Math.abs(minecart.velocity.x)).toBeLessThanOrEqual(0.4 + 1e-9)
    expect(Math.abs(minecart.velocity.x)).toBeGreaterThan(0.3)
  })

  test("an unpowered line does not accelerate and friction stops the cart", () => {
    const blocks: [number, number, number, number][] = []
    for (let x = 0; x < 10; x++) blocks.push([x, 0, 0, POWERED_RAIL_EAST_WEST_OFF])
    const world = testWorld(blocks)
    const minecart = cart({ velocity: { x: 0.2, y: 0, z: 0 } })

    for (let i = 0; i < 5; i++) tickMinecart(minecart, world, false)

    expect(Math.abs(minecart.velocity.x)).toBeLessThan(0.2)
  })

  test("detector rails are reported as such", () => {
    const world = testWorld([[0, 0, 0, DETECTOR_RAIL_EAST_WEST]])
    const minecart = cart({
      position: { x: 0.5, y: 0.0625, z: 0.5 },
      velocity: { x: 0.05, y: 0, z: 0 },
    })

    tickMinecart(minecart, world)

    expect(minecart.railKind).toBe("detector")
    expect(railUnder(world, minecart.position)?.info.shape).toBe("east_west")
  })

  test("rail metadata clears on the tick the cart leaves the rail", () => {
    const minecart = cart({ railKind: "normal", railDirection: { x: 0, z: 1 }, onRail: true })
    tickMinecart(minecart, testWorld())
    expect(minecart.onRail).toBe(false)
    expect(minecart.railKind).toBeUndefined()
    expect(minecart.railDirection).toBeUndefined()
  })
})

describe("boat bubble columns and damage", () => {
  function boat(overrides: Partial<Boat> = {}): Boat {
    return {
      position: { x: 0.5, y: 0.4, z: 0.5 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      width: 1.375,
      height: BOAT_HEIGHT,
      ...overrides,
    }
  }

  test("an upward column boosts the boat", () => {
    const world = testWorld([
      [0, 0, 0, BUBBLE_COLUMN_UP],
      [0, 1, 0, BUBBLE_COLUMN_UP],
    ])
    const b = boat()
    expect(applyBoatBubbleColumn(b, world)).toBe(true)
    expect(b.velocity.y).toBeGreaterThan(0)
  })

  test("a downward column pulls the boat down", () => {
    const world = testWorld([
      [0, 0, 0, BUBBLE_COLUMN_DOWN],
      [0, 1, 0, BUBBLE_COLUMN_DOWN],
    ])
    const b = boat()
    expect(applyBoatBubbleColumn(b, world)).toBe(true)
    expect(b.velocity.y).toBeLessThan(0)
  })

  test("tickBoat carries the bubble boost into the tick", () => {
    const blocks: [number, number, number, number][] = []
    for (let y = 0; y <= 3; y++) blocks.push([0, y, 0, BUBBLE_COLUMN_UP])
    const b = boat()
    const before = b.velocity.y
    tickBoat(b, testWorld(blocks), defaultVehicleControls())
    expect(b.velocity.y).toBeGreaterThan(before)
  })

  test("hits build damage and the timers decay", () => {
    const b = boat()
    expect(damageBoat(b, 3)).toBe(false)
    expect(b.hurtTime).toBe(10)
    expect(b.damage).toBe(30)

    tickBoatTimers(b)
    expect(b.hurtTime).toBe(9)
    expect(b.damage).toBe(29)

    expect(damageBoat(b, 2)).toBe(true)
    expect(b.damage).toBe(0)
  })
})

describe("vehicle vs entity blocking", () => {
  function vehicle(overrides: Partial<Vehicle> = {}): Vehicle {
    return {
      position: { x: 0.5, y: 0, z: 0.5 },
      velocity: { x: 0, y: 0, z: 0.3 },
      yaw: 0,
      width: 0.98,
      height: 0.7,
      ...overrides,
    }
  }

  test("a vehicle is pushed out of an overlapping entity", () => {
    const cart = vehicle()
    const other = { id: 2, position: { x: 0.5, y: 0, z: 0.8 }, width: 0.6, height: 1.8 }

    expect(blockVehicleAgainstEntities(cart, [other])).toBe(true)
    expect(cart.position.z).toBeCloseTo(0.01, 6)
    expect(cart.velocity.z).toBe(0)
  })

  test("ignored ids (the driver) do not block", () => {
    const cart = vehicle()
    const driver = { id: 7, position: { x: 0.5, y: 0, z: 0.5 }, width: 0.6, height: 1.8 }

    expect(blockVehicleAgainstEntities(cart, [driver], [7])).toBe(false)
    expect(cart.position.z).toBe(0.5)
    expect(cart.velocity.z).toBe(0.3)
  })

  test("applyVehicleMovement blocks against supplied entities", () => {
    const cart = vehicle()
    const other = { id: 2, position: { x: 0.5, y: 0, z: 0.9 }, width: 0.6, height: 1.8 }

    applyVehicleMovement(cart, defaultVehicleControls(), {
      acceleration: 0,
      drag: 1,
      maxSpeed: 1,
      gravity: 0,
      entities: [other],
      ignoreEntityIds: [],
    })

    expect(cart.position.z).toBeLessThan(0.5)
    expect(cart.velocity.z).toBe(0)
  })

  test("entity separation cannot push a vehicle through a wall", () => {
    const world = testWorld([[0, 0, 0, STONE]])
    const cart = vehicle({ position: { x: 1.5, y: 0, z: 0.5 }, velocity: { x: 0, y: 0, z: 0 } })
    const other = { id: 2, position: { x: 1.9, y: 0, z: 0.5 }, width: 0.6, height: 1.8 }

    expect(blockVehicleAgainstEntities(cart, [other], [], world)).toBe(true)
    expect(cart.position.x).toBeGreaterThanOrEqual(1.49)
  })
})
