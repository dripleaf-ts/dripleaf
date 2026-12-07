import {
  PlayClientboundDebugEventPacket,
  PlayClientboundDebugSamplePacket,
  PlayClientboundExplodePacket,
  PlayClientboundLevelParticlesPacket,
} from "@dripleaf/protocol"
import { describe, expect, test } from "bun:test"
import { Reader, Writer } from "@dripleaf/codec"
import { readParticle, writeParticle, type Particle } from "../packages/protocol/src/particles"
import type { PacketClass } from "../packages/protocol/src/packets"
import type { ItemStack } from "@dripleaf/components"

function roundTripParticle(value: Particle): Particle {
  const writer = new Writer()
  writeParticle(writer, value)
  return readParticle(new Reader(writer.finish()))
}

function roundTrip<D>(PacketClass: PacketClass<D>, value: D): D {
  const writer = new Writer()
  new PacketClass(value).write(writer)
  return PacketClass.read(new Reader(writer.finish())).data
}

const item: ItemStack = { id: 1, count: 2, patch: { added: new Map(), removed: new Set() } }

describe("particle codec", () => {
  test("round trips block particles", () => {
    expect(roundTripParticle({ type: 1, blockState: 42 })).toEqual({ type: 1, blockState: 42 })
    expect(roundTripParticle({ type: 125, blockState: 7 })).toEqual({ type: 125, blockState: 7 })
  })

  test("round trips dust and dust color transition", () => {
    expect(roundTripParticle({ type: 21, color: 0xff112233, scale: 1.5 })).toEqual({
      type: 21,
      color: 0xff112233,
      scale: 1.5,
    })
    expect(roundTripParticle({ type: 22, from: 0xff0000, to: 0x00ff00, scale: 2 })).toEqual({
      type: 22,
      from: 0xff0000,
      to: 0x00ff00,
      scale: 2,
    })
  })

  test("round trips spell, sculk charge and shriek", () => {
    expect(roundTripParticle({ type: 23, color: 0xffffff, power: 0.75 })).toEqual({
      type: 23,
      color: 0xffffff,
      power: 0.75,
    })
    expect(roundTripParticle({ type: 48, roll: 0.25 })).toEqual({ type: 48, roll: 0.25 })
    expect(roundTripParticle({ type: 115, delay: 9 })).toEqual({ type: 115, delay: 9 })
  })

  test("round trips item and geyser variants", () => {
    expect(roundTripParticle({ type: 57, item })).toEqual({ type: 57, item })
    expect(roundTripParticle({ type: 7, waterBlocks: 12 })).toEqual({ type: 7, waterBlocks: 12 })
    expect(roundTripParticle({ type: 8, waterBlocks: 3, burstImpulseBase: 1.25 })).toEqual({
      type: 8,
      waterBlocks: 3,
      burstImpulseBase: 1.25,
    })
  })

  test("round trips vibration position sources", () => {
    expect(
      roundTripParticle({ type: 58, source: { kind: "block", position: { x: 1, y: 2, z: 3 } }, ticks: 20 }),
    ).toEqual({ type: 58, source: { kind: "block", position: { x: 1, y: 2, z: 3 } }, ticks: 20 })
    expect(roundTripParticle({ type: 58, source: { kind: "entity", entityId: 99, yOffset: 0.5 }, ticks: 5 })).toEqual({
      type: 58,
      source: { kind: "entity", entityId: 99, yOffset: 0.5 },
      ticks: 5,
    })
  })

  test("round trips trail", () => {
    expect(roundTripParticle({ type: 59, target: { x: 1.5, y: 2.5, z: 3.5 }, color: 0x123456, duration: 40 })).toEqual({
      type: 59,
      target: { x: 1.5, y: 2.5, z: 3.5 },
      color: 0x123456,
      duration: 40,
    })
  })
})

describe("particle packets", () => {
  test("round trips explode", () => {
    const value = {
      center: { x: 1, y: 2, z: 3 },
      radius: 4,
      blockCount: 12,
      playerKnockback: { x: 0.1, y: 0.2, z: 0.3 },
      explosionParticle: { type: 30 },
      explosionSound: 6,
      blockParticles: [
        { particle: { type: 21, color: 0xffffff, scale: 1 }, scaling: 1.5, speed: 0.25, weight: 3 },
        { particle: { type: 1, blockState: 55 }, scaling: 0.5, speed: 0.125, weight: 1 },
      ],
      playSound: true,
    }
    expect(roundTrip(PlayClientboundExplodePacket, value)).toEqual(value)
  })

  test("round trips level_particles", () => {
    const value = {
      particle: { type: 22, from: 0xff0000, to: 0x00ff00, scale: 1 },
      overrideLimiter: false,
      alwaysShow: true,
      pos: { x: 10, y: 64, z: -10 },
      xDist: 0.5,
      yDist: 0.5,
      zDist: 0.5,
      xMaxSpeed: 0.25,
      yMaxSpeed: 0.25,
      zMaxSpeed: 0.25,
      count: 20,
      randomizationKind: 2,
    }
    expect(roundTrip(PlayClientboundLevelParticlesPacket, value)).toEqual(value)
  })

  test("round trips debug sample and debug event", () => {
    expect(roundTrip(PlayClientboundDebugSamplePacket, { sample: [1n, 2n, 3n], type: 0 })).toEqual({
      sample: [1n, 2n, 3n],
      type: 0,
    })
    expect(roundTrip(PlayClientboundDebugEventPacket, { subscription: 14, value: { x: 1, y: 2, z: 3 } })).toEqual({
      subscription: 14,
      value: { x: 1, y: 2, z: 3 },
    })
  })
})
