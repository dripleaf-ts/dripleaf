import { describe, expect, test } from "bun:test"
import { DataComponentPatch } from "dripleaf/protocol"
import {
  PlayClientboundMerchantOffersPacket,
  PlayClientboundContainerSetDataPacket,
  PlayClientboundContainerSetSlotPacket,
  PlayClientboundMoveEntityPosPacket,
  PlayClientboundSetScorePacket,
  PlayClientboundUpdateMobEffectPacket,
  PlayServerboundSetCreativeModeSlotPacket,
  PlayServerboundSetCarriedItemPacket,
  PlayServerboundContainerClickPacket,
} from "dripleaf/packets"
import { Reader } from "dripleaf/codec"

describe("protocol regressions", () => {
  test("container packet signed shorts preserve negative values", () => {
    const data = PlayClientboundContainerSetDataPacket.fromBuffer(Uint8Array.of(0, 0, 1, 255, 255))
    expect(data.data).toEqual({ containerId: 0, id: 1, value: -1 })
    expect([...data.toBuffer()]).toEqual([0, 0, 1, 255, 255])

    const slot = PlayClientboundContainerSetSlotPacket.fromBuffer(Uint8Array.of(0, 0, 255, 255, 0))
    expect(slot.data.slot).toBe(-1)
    const creative = PlayServerboundSetCreativeModeSlotPacket.fromBuffer(Uint8Array.of(255, 255, 0))
    expect(creative.data.slot).toBe(-1)
    expect([...creative.toBuffer()]).toEqual([255, 255, 0])
    expect(PlayServerboundSetCarriedItemPacket.fromBuffer(Uint8Array.of(255, 255)).data.slot).toBe(-1)
    const click = PlayServerboundContainerClickPacket.fromBuffer(Uint8Array.of(0, 0, 255, 255, 255, 0, 0, 0))
    expect(click.data).toMatchObject({ slot: -1, button: -1 })
  })

  test("negative varint fields survive a round trip", () => {
    expect(new Reader(verint(-5)).readVarIntSigned()).toBe(-5)

    const score = new PlayClientboundSetScorePacket({
      owner: "alice",
      objectiveName: "points",
      score: -5,
      display: null,
      numberFormat: null,
    })
    expect(PlayClientboundSetScorePacket.fromBuffer(score.toBuffer()).data.score).toBe(-5)

    const effect = new PlayClientboundUpdateMobEffectPacket({
      entityId: 1,
      effect: 2,
      amplifier: 0,
      duration: -1,
      flags: 0,
    })
    expect(PlayClientboundUpdateMobEffectPacket.fromBuffer(effect.toBuffer()).data.duration).toBe(-1)
  })

  test("merchant costs use a component predicate, not a full patch", () => {
    const packet = new PlayClientboundMerchantOffersPacket({
      containerId: 1,
      offers: [
        {
          baseCostA: { item: 1, count: 2, patch: new DataComponentPatch() },
          result: { id: 2, count: 1, patch: new DataComponentPatch() },
          costB: null,
          outOfStock: false,
          uses: 0,
          maxUses: 1,
          xp: 0,
          specialPriceDiff: 0,
          priceMultiplier: 0,
          demand: 0,
        },
      ],
      villagerLevel: 1,
      villagerXp: 0,
      showProgress: false,
      canRestock: true,
    })

    const decoded = PlayClientboundMerchantOffersPacket.fromBuffer(packet.toBuffer()).data
    expect(decoded.offers[0]?.baseCostA).toEqual({ item: 1, count: 2, patch: new DataComponentPatch() })
  })

  test("entity movement keeps stepped movement", () => {
    const packet = new PlayClientboundMoveEntityPosPacket({
      entityId: 1,
      dx: 0.25,
      dy: 0,
      dz: 0,
      yaw: 0,
      pitch: 0,
      onGround: true,
      steps: [{ ticks: 2, dx: 0.25, dy: 0, dz: 0 }],
    })

    const decoded = PlayClientboundMoveEntityPosPacket.fromBuffer(packet.toBuffer()).data
    expect(decoded.steps).toEqual([{ ticks: 2, dx: 0.25, dy: 0, dz: 0 }])
    expect(decoded.dx).toBe(0.25)
  })
})

function verint(value: number): Uint8Array {
  const out: number[] = []
  let v = value >>> 0
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80)
    v >>>= 7
  }
  out.push(v)
  return Uint8Array.from(out)
}
