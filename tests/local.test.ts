import { describe, expect, test } from "bun:test"
import { Items, Writer, type ChunkData, type ItemStack } from "@dripleaf/protocol"
import { LocalClient } from "../packages/bot/src/local"
import { World } from "../packages/bot/src/world"

const STONE = 1
const OAK_SLAB_BOTTOM = 15180

function stack(id: number, count = 1): ItemStack {
  return { id, count, patch: { added: new Map(), removed: new Set() } }
}

function chunkPacket(
  options: {
    x?: number
    z?: number
    biome?: number
    blockEntities?: ChunkData["blockEntities"]
  } = {},
): ChunkData {
  const writer = new Writer()
  writer.writeI16(0).writeI16(0)
  writer.writeU8(0).writeVarInt(0)
  writer.writeU8(0).writeVarInt(options.biome ?? 0)
  return {
    x: options.x ?? 0,
    z: options.z ?? 0,
    heightmaps: [],
    data: writer.finish(),
    blockEntities: options.blockEntities ?? [],
    skyLightMask: new Uint8Array(),
    blockLightMask: new Uint8Array(),
    emptySkyLightMask: new Uint8Array(),
    emptyBlockLightMask: new Uint8Array(),
    skyLight: [],
    blockLight: [],
  }
}

function flatClient(): LocalClient {
  const client = new LocalClient()
  for (let x = -8; x <= 8; x++) {
    for (let z = -8; z <= 8; z++) client.setBlock(x, 0, z, STONE)
  }
  client.teleport({ x: 0.5, y: 1, z: 0.5 })
  return client
}

describe("LocalClient physics", () => {
  test("gravity lands the player on the floor", () => {
    const client = flatClient()
    client.teleport({ x: 0.5, y: 4, z: 0.5 })

    client.tickOnce()
    expect(client.position.y).toBeLessThan(4)
    expect(client.onGround).toBe(false)

    for (let i = 0; i < 60; i++) client.tickOnce()
    expect(client.onGround).toBe(true)
    expect(client.position.y).toBeCloseTo(1, 5)
  })

  test("forward control moves along the facing direction", () => {
    const client = flatClient()
    client.look(0, 0)
    client.setControlState("forward", true)

    for (let i = 0; i < 20; i++) client.tickOnce()

    expect(client.position.z).toBeGreaterThan(1)
    expect(client.onGround).toBe(true)
  })

  test("jump leaves the ground and comes back down", () => {
    const client = flatClient()
    client.tickOnce()

    client.setControlState("jump", true)
    client.tickOnce()
    expect(client.velocity.y).toBeGreaterThan(0)
    expect(client.position.y).toBeGreaterThan(1)

    client.clearControls()
    for (let i = 0; i < 60; i++) client.tickOnce()
    expect(client.onGround).toBe(true)
    expect(client.position.y).toBeCloseTo(1, 5)
  })

  test("steps up a slab while walking", () => {
    const client = flatClient()
    client.setBlock(0, 1, 1, OAK_SLAB_BOTTOM)
    client.look(0, 0)
    client.setControlState("forward", true)

    for (let i = 0; i < 6; i++) client.tickOnce()

    expect(client.position.z).toBeGreaterThan(1)
    expect(client.position.y).toBeCloseTo(1.5, 5)
  })

  test("a full block wall stops horizontal movement", () => {
    const client = flatClient()
    client.setBlock(0, 1, 1, STONE)
    client.setBlock(0, 2, 1, STONE)
    client.look(0, 0)
    client.setControlState("forward", true)

    for (let i = 0; i < 20; i++) client.tickOnce()

    expect(client.position.z).toBeLessThanOrEqual(0.71)
    expect(client.physics.horizontalCollision).toBe(true)
  })
})

describe("LocalClient health", () => {
  test("damage, heal and a single death event", () => {
    const client = flatClient()
    const deaths: unknown[] = []
    client.events.on("death", (event) => deaths.push(event))

    client.damage(5)
    expect(client.health).toBe(15)
    expect(client.dead).toBe(false)

    client.heal(3)
    expect(client.health).toBe(18)

    client.damage(20)
    expect(client.health).toBe(0)
    expect(client.dead).toBe(true)
    expect(deaths).toHaveLength(1)

    client.damage(5)
    expect(deaths).toHaveLength(1)

    client.heal(1)
    expect(client.health).toBe(1)
    expect(client.dead).toBe(false)
  })

  test("fall damage is applied after landing", () => {
    const client = flatClient()
    client.teleport({ x: 0.5, y: 8, z: 0.5 })

    const start = client.health
    for (let i = 0; i < 120; i++) client.tickOnce()
    expect(client.onGround).toBe(true)
    expect(client.health).toBeLessThan(start)
  })
})

describe("LocalClient lifecycle and blocks", () => {
  test("start, pause and stop change running state", () => {
    const client = flatClient()
    expect(client.running).toBe(false)

    client.start()
    expect(client.running).toBe(true)
    expect(client.paused).toBe(false)

    client.pause()
    expect(client.running).toBe(true)
    expect(client.paused).toBe(true)

    client.start()
    expect(client.paused).toBe(false)

    client.stop()
    expect(client.running).toBe(false)
    expect(client.paused).toBe(false)
  })

  test("manual ticks count and emit tick/move events", () => {
    const client = flatClient()
    const ticks: number[] = []
    let moves = 0
    client.events.on("tick", (event) => ticks.push(event.tick))
    client.events.on("move", () => moves++)

    client.teleport({ x: 0.5, y: 3, z: 0.5 })
    client.tickOnce()

    expect(client.tick).toBe(1)
    expect(ticks).toEqual([1])
    expect(moves).toBe(1)
  })

  test("setBlock updates the world and emits a blockChange event", () => {
    const client = new LocalClient()
    const changes: { stateId: number; previous: number | null }[] = []
    client.events.on("blockChange", (event) => changes.push(event))

    expect(client.world.blockAt(0, 0, 0)?.stateId).toBeUndefined()
    client.setBlock(0, 0, 0, "stone")
    expect(client.world.blockAt(0, 0, 0)?.stateId).toBe(STONE)
    expect(changes).toHaveLength(1)
    expect(changes[0]!.stateId).toBe(STONE)
    expect(changes[0]!.previous).toBeNull()

    client.setBlock(0, 0, 0, "air")
    expect(client.world.blockAt(0, 0, 0)?.stateId).toBe(0)
    expect(changes[1]!.previous).toBe(STONE)
  })

  test("lookAt points at a target", () => {
    const client = flatClient()
    client.lookAt({ x: 0.5, y: 2.62, z: 5.5 })
    expect(client.yaw).toBeCloseTo(0, 5)
    expect(client.pitch).toBeCloseTo(0, 5)
  })

  test("world swaps clear fall tracking but preserve flight settings", () => {
    const client = new LocalClient()
    client.physics.fallDistance = 12
    client.physics.fallFlying = true
    client.physics.flying = true
    client.physics.noclip = true
    client.physics.airSupply = 123

    client.attachWorld(new World())

    expect(client.physics.fallDistance).toBe(0)
    expect(client.physics.fallFlying).toBe(false)
    expect(client.physics.flying).toBe(true)
    expect(client.physics.noclip).toBe(true)
    expect(client.physics.airSupply).toBe(123)
  })

  test("respawn clears fall tracking", () => {
    const client = flatClient()
    client.damage(client.health)
    client.physics.fallDistance = 8
    client.physics.fallDamage = 5
    client.physics.fallFlying = true

    client.respawn()

    expect(client.physics.fallDistance).toBe(0)
    expect(client.physics.fallDamage).toBe(0)
    expect(client.physics.fallFlying).toBe(false)
  })
})

describe("LocalClient chunks and block entities", () => {
  test("loadChunk feeds the world, exposes biomes and unloads cleanly", () => {
    const client = new LocalClient({ world: new World(0, 16) })
    client.loadChunk(
      chunkPacket({
        biome: 7,
        blockEntities: [{ x: 1, y: 2, z: 3, type: 9, nbt: null }],
      }),
    )

    expect(client.world.blockAt(0, 0, 0)?.stateId).toBe(0)
    expect(client.getBiome(3, 2, 9)).toBe(7)
    expect(client.getBiome(0, 16, 0)).toBeNull()

    const entity = client.getBlockEntity(1, 2, 3)
    expect(entity?.type).toBe(9)
    expect(entity?.x).toBe(1)
    expect(entity?.y).toBe(2)

    client.setBlock(0, 0, 0, STONE)
    expect(client.world.blockAt(0, 0, 0)?.stateId).toBe(STONE)

    client.unloadChunk(0, 0)
    expect(client.world.blockAt(0, 0, 0)).toBeUndefined()
    expect(client.getBlockEntity(1, 2, 3)).toBeNull()
  })
})

describe("LocalClient entities", () => {
  test("overlapping entities push each other apart", () => {
    const client = flatClient()
    const other = client.spawnEntity({ id: 1, position: { x: 0.5, y: 1, z: 0.5 } })

    client.tickOnce()

    expect(other.velocity.x).toBeLessThan(0)
    expect(client.velocity.x).toBeGreaterThan(0)
  })

  test("spawn, move and remove", () => {
    const client = flatClient()
    const spawned: number[] = []
    const removed: number[] = []
    client.events.on("entitySpawn", (entity) => spawned.push(entity.id))
    client.events.on("entityRemove", (event) => removed.push(event.id))

    const player = client.spawnPlayer({ x: 1.5, y: 1, z: 2.5 }, { id: 5, name: "Rival" })
    expect(player.type).toBeGreaterThan(0)
    expect(player.name).toBe("Rival")
    expect(spawned).toEqual([5])

    client.moveEntity(5, { x: 4, y: 1, z: 2 })
    expect(client.entities.get(5)?.position.x).toBe(4)

    expect(client.removeEntity(5)).toBe(true)
    expect(removed).toEqual([5])
    expect(client.entities.get(5)).toBeUndefined()
  })
})

describe("LocalClient combat", () => {
  test("attack applies charged damage and respects the cooldown", () => {
    const client = flatClient()
    client.tickOnce()
    const target = client.spawnEntity({ id: 1, position: { x: 0.5, y: 1, z: 1.5 }, health: 20 })

    expect(client.canAttack()).toBe(false)

    const first = client.attack(1)
    expect(first).not.toBeNull()
    expect(target.health).toBeLessThan(20)
    expect(client.canAttack()).toBe(false)

    for (let i = 0; i < 5; i++) client.tickOnce()
    expect(client.canAttack()).toBe(true)

    const second = client.attack(1)
    expect(second).not.toBeNull()
    expect(second!.damage).toBeGreaterThan(first!.damage)
    expect(target.health).toBeCloseTo(20 - first!.damage - second!.damage, 5)
  })

  test("a killing blow emits entityDeath", () => {
    const client = flatClient()
    client.tickOnce()
    const deaths: { id: number; killer: number | null }[] = []
    client.events.on("entityDeath", (event) => deaths.push(event))
    const target = client.spawnEntity({ id: 1, position: { x: 0.5, y: 1, z: 1.5 }, health: 0.1 })

    for (let i = 0; i < 5; i++) client.tickOnce()
    client.attack(1)

    expect(target.dead).toBe(true)
    expect(target.health).toBe(0)
    expect(deaths).toEqual([{ id: 1, killer: client.entityId }])
  })

  test("sprint hits knock the target back and slow the attacker", () => {
    const client = flatClient()
    client.tickOnce()
    const target = client.spawnEntity({ id: 1, position: { x: 0.5, y: 1, z: 1.5 } })
    client.setControlState("sprint", true)

    for (let i = 0; i < 5; i++) client.tickOnce()
    const velocityBefore = { ...client.velocity }
    client.attack(1)

    expect(target.velocity.z).toBeGreaterThan(0)
    expect(Math.abs(client.velocity.x)).toBeLessThanOrEqual(Math.abs(velocityBefore.x) + 1e-9)
  })
})

describe("LocalClient inventory, effects and attributes", () => {
  test("held item follows the selected hotbar slot", () => {
    const client = flatClient()
    const sword = stack(STONE)
    const pickaxe = stack(2)

    client.setSlot(36, sword)
    expect(client.heldItem).toEqual(sword)
    expect(Items.byId[client.heldItem!.id]?.name).toBe("stone")

    client.selectSlot(1)
    client.setHeldItem(pickaxe)
    expect(client.heldItem).toEqual(pickaxe)
    expect(client.inventory.slots[36]).toEqual(sword)
  })

  test("speed and movement_speed feed the physics modifiers", () => {
    const client = flatClient()
    client.tickOnce()

    client.setEffect(0, 1)
    client.tickOnce()
    expect(client.physics.modifiers.speedMultiplier).toBeCloseTo(1.4, 5)

    client.setAttribute("movement_speed", 0.2)
    client.tickOnce()
    expect(client.physics.modifiers.speedMultiplier).toBeCloseTo(2.8, 5)

    client.removeEffect(0)
    client.tickOnce()
    expect(client.physics.modifiers.speedMultiplier).toBeCloseTo(2, 5)
  })

  test("slow falling prevents fall damage", () => {
    const client = flatClient()
    client.setEffect(27)
    client.teleport({ x: 0.5, y: 8, z: 0.5 })

    const start = client.health
    for (let i = 0; i < 250; i++) client.tickOnce()

    expect(client.onGround).toBe(true)
    expect(client.health).toBe(start)
  })

  test("regeneration heals over its interval and resistance shaves damage", () => {
    const client = flatClient()
    client.damage(8)
    client.setEffect(9, 0)

    for (let i = 0; i < 50; i++) client.tickOnce()
    expect(client.health).toBe(13)

    client.setEffect(10, 0)
    client.damage(5)
    expect(client.health).toBe(9)
  })
})
