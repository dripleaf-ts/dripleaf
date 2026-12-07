import { describe, expect, test } from "bun:test"
import { EntityTracking } from "../packages/bot/src/entity-extras"
import { WorldEvents } from "../packages/bot/src/world-events"

describe("passengers", () => {
  test("tracks driver and passengers both ways", () => {
    const state = new EntityTracking()
    state.setPassengers({ vehicle: 1, passengers: [2, 3] })

    expect(state.driverOf(1)).toBe(2)
    expect(state.passengersOf(1)).toEqual([2, 3])
    expect(state.vehicleOfEntity(3)).toBe(1)
    expect(state.isRiding(2)).toBe(true)

    state.setPassengers({ vehicle: 4, passengers: [3] })
    expect(state.passengersOf(1)).toEqual([2])
    expect(state.vehicleOfEntity(3)).toBe(4)

    state.setPassengers({ vehicle: 1, passengers: [] })
    expect(state.driverOf(1)).toBeUndefined()
    expect(state.passengersOf(1)).toEqual([])
  })

  test("removeEntity drops rider and vehicle side", () => {
    const state = new EntityTracking()
    state.setPassengers({ vehicle: 1, passengers: [2, 3] })
    state.removeEntity(2)
    expect(state.passengersOf(1)).toEqual([3])

    state.removeEntity(1)
    expect(state.vehicleOfEntity(3)).toBeUndefined()
  })
})

describe("entity links", () => {
  test("sets and removes leashes", () => {
    const state = new EntityTracking()
    state.setEntityLink({ sourceId: 10, destId: 20 })
    expect(state.linkedTo(10)).toBe(20)
    expect(state.leashHolderOf(20)).toBe(10)

    state.setEntityLink({ sourceId: -1, destId: 20 })
    expect(state.linkedTo(10)).toBeUndefined()

    state.setEntityLink({ sourceId: 10, destId: 20 })
    state.setEntityLink({ sourceId: 10, destId: -1 })
    expect(state.linkedTo(10)).toBeUndefined()
  })
})

describe("position sync", () => {
  test("tracks teleports and dedupes repeats", () => {
    const state = new EntityTracking()
    const packet = {
      entityId: 7,
      pathKind: 0,
      position: { x: 1, y: 2, z: 3 },
      steps: [],
      yaw: 90,
      pitch: 10,
      onGround: true,
    }
    expect(state.positionSync(packet)).toBe(true)
    expect(state.positionSync(packet)).toBe(true)
    expect(state.positionOf(7)).toEqual({ x: 1, y: 2, z: 3 })
    expect(state.positionSyncOf(7)?.yaw).toBe(90)

    expect(state.positionSync({ ...packet, position: { x: 4, y: 2, z: 3 } })).toBe(true)
    expect(state.positionOf(7)).toEqual({ x: 4, y: 2, z: 3 })
  })

  test("uses the last step of a path", () => {
    const state = new EntityTracking()
    const packet = {
      entityId: 8,
      pathKind: 1,
      position: null,
      steps: [
        { position: { x: 0, y: 0, z: 0 }, tickOffset: 0 },
        { position: { x: 1, y: 0, z: 0 }, tickOffset: 1 },
      ],
      yaw: 0,
      pitch: 0,
      onGround: false,
    }
    expect(state.positionSync(packet)).toBe(true)
    expect(state.positionOf(8)).toEqual({ x: 1, y: 0, z: 0 })
    expect(state.positionSync(packet)).toBe(true)
    expect(
      state.positionSync({ ...packet, steps: [...packet.steps, { position: { x: 2, y: 0, z: 0 }, tickOffset: 2 }] }),
    ).toBe(true)
  })
})

describe("entity extras", () => {
  test("keeps head yaw, last entity event and bounded animations", () => {
    const state = new EntityTracking(2)
    state.rotateHead({ entityId: 1, headYaw: -45 })
    state.entityEvent({ entityId: 1, eventId: 3 })
    state.animate({ entityId: 1, action: 0 })
    state.animate({ entityId: 2, action: 1 })
    state.animate({ entityId: 1, action: 2 })

    expect(state.headYawOf(1)).toBe(-45)
    expect(state.entityEventOf(1)).toBe(3)
    expect(state.animations).toHaveLength(2)
    expect(state.lastAnimation()?.action).toBe(2)
    expect(state.animationsOf(1)).toHaveLength(1)
  })

  test("collect aliases takeItemEntity", () => {
    const state = new EntityTracking()
    state.collect({ itemId: 10, playerId: 20, amount: 3 })
    expect(state.lastPickup()).toMatchObject({ itemId: 10, playerId: 20, amount: 3 })
    expect(state.pickups).toHaveLength(1)
  })
})

const soundHolder = { id: 1, soundId: "", range: null }

describe("sounds", () => {
  test("normalises block sounds to block coordinates", () => {
    const events = new WorldEvents()
    events.sound({ sound: soundHolder, source: 0, x: 80, y: -8, z: 16, volume: 1, pitch: 1.2, seed: 5n })
    expect(events.lastSound?.position).toEqual({ x: 10, y: -1, z: 2 })
    expect(events.lastSound?.entityId).toBeNull()

    events.soundEntity({ sound: soundHolder, source: 0, entityId: 4, volume: 0.5, pitch: 1, seed: 0n })
    expect(events.lastSound).toMatchObject({ entityId: 4, position: null })
    expect(events.recentSounds).toHaveLength(2)
  })

  test("bounds history and records stop_sound", () => {
    const events = new WorldEvents(2)
    for (let i = 0; i < 5; i++) {
      events.sound({ sound: soundHolder, source: 0, x: i, y: 0, z: 0, volume: 1, pitch: 1, seed: 0n })
    }
    expect(events.recentSounds).toHaveLength(2)
    events.stopSound({ source: 0, name: "minecraft:block.note_block.harp" })
    expect(events.lastStopSound?.name).toBe("minecraft:block.note_block.harp")
  })
})

describe("world events", () => {
  test("stores particles and explosions", () => {
    const events = new WorldEvents()
    const particle = { type: 1 }
    events.levelParticles({
      particle,
      overrideLimiter: false,
      alwaysShow: false,
      pos: { x: 1, y: 2, z: 3 },
      xDist: 0,
      yDist: 0,
      zDist: 0,
      xMaxSpeed: 0,
      yMaxSpeed: 0,
      zMaxSpeed: 0,
      count: 4,
      randomizationKind: 0,
    })
    expect(events.lastParticles?.count).toBe(4)
    expect(events.particles).toHaveLength(1)

    events.explode({
      center: { x: 0, y: 64, z: 0 },
      radius: 4,
      blockCount: 10,
      playerKnockback: null,
      explosionParticle: particle,
      explosionSound: 1,
      blockParticles: [],
      playSound: true,
    })
    expect(events.lastExplosion?.radius).toBe(4)
    expect(events.explosions).toHaveLength(1)
  })

  test("stores block and level events", () => {
    const events = new WorldEvents()
    events.blockEvent({ position: { x: 1, y: 2, z: 3 }, actionId: 1, actionParameter: 2, block: 4 })
    expect(events.lastBlockEvent).toMatchObject({ actionId: 1, actionParameter: 2, block: 4 })

    events.levelEvent({ eventType: 1001, position: { x: 0, y: 0, z: 0 }, data: 0, global: false })
    expect(events.lastLevelEvent?.eventType).toBe(1001)
  })

  test("tracks ticking state and accumulates steps", () => {
    const events = new WorldEvents()
    events.applyTickingState({ tickRate: 20, frozen: true })
    expect(events.ticking).toEqual({ tickRate: 20, frozen: true })

    events.applyTickingStep({ steps: 2 })
    events.applyTickingStep({ steps: 3 })
    expect(events.tickingSteps).toBe(5)
    expect(events.lastTickingStep?.total).toBe(5)

    events.reset()
    expect(events.tickingSteps).toBe(0)
    expect(events.recentSounds).toHaveLength(0)
  })
})
