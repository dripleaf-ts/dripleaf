import { describe, expect, test } from "bun:test"
import { EntityState } from "../packages/bot/src/entity-state"

const item = (id: number) => ({
  id,
  count: 1,
  patch: { added: new Map<number, unknown>(), removed: new Set<number>() },
})

describe("entity attributes", () => {
  test("adds attributes, replaces them and computes effective values", () => {
    const state = new EntityState()
    state.updateAttributes({
      entityId: 1,
      values: [{ attribute: 0, base: 10, modifiers: [] }],
    })
    expect(state.attribute(1, 0)?.base).toBe(10)
    expect(state.effectiveAttribute(1, 0)).toBe(10)

    state.updateAttributes({
      entityId: 1,
      values: [
        {
          attribute: 0,
          base: 10,
          modifiers: [
            { id: "add", amount: 2, operation: 0 },
            { id: "base", amount: 0.5, operation: 1 },
            { id: "total", amount: 0.1, operation: 2 },
          ],
        },
      ],
    })
    expect(state.attribute(1, 0)?.modifiers.size).toBe(3)

    expect(state.effectiveAttribute(1, 0)).toBeCloseTo(18.7)
  })

  test("removeEntity drops attributes, effects and equipment", () => {
    const state = new EntityState()
    state.updateAttributes({ entityId: 1, values: [{ attribute: 0, base: 10, modifiers: [] }] })
    state.updateEffect({ entityId: 1, effect: 3, amplifier: 0, duration: 100, flags: 0 })
    state.setEquipment({ entityId: 1, equipment: [{ slot: 0, item: item(1) }] })

    state.removeEntity(1)
    expect(state.attribute(1, 0)).toBeUndefined()
    expect(state.effect(1, 3)).toBeUndefined()
    expect(state.equipmentOf(1)).toBeUndefined()
  })
})

describe("entity effects", () => {
  test("adds, changes and removes effects", () => {
    const state = new EntityState()
    state.updateEffect({ entityId: 2, effect: 1, amplifier: 0, duration: 200, flags: 0b111 })
    expect(state.effect(2, 1)).toEqual({
      id: 1,
      amplifier: 0,
      duration: 200,
      ambient: true,
      showParticles: true,
      showIcon: true,
      blend: false,
    })

    state.updateEffect({ entityId: 2, effect: 1, amplifier: 2, duration: 40, flags: 0 })
    expect(state.effect(2, 1)?.amplifier).toBe(2)
    expect(state.effect(2, 1)?.ambient).toBe(false)
    expect(state.activeEffects(2)).toHaveLength(1)

    state.removeEffect({ entityId: 2, effect: 1 })
    expect(state.effect(2, 1)).toBeUndefined()
    expect(state.activeEffects(2)).toEqual([])
  })

  test("entityEffect applies the same way as updateEffect", () => {
    const state = new EntityState()
    state.entityEffect({ entityId: 3, effect: 5, amplifier: 1, duration: 20, flags: 0 })
    expect(state.effect(3, 5)?.amplifier).toBe(1)
  })
})

describe("entity equipment", () => {
  test("sets, changes and clears slots", () => {
    const state = new EntityState()
    state.setEquipment({
      entityId: 4,
      equipment: [
        { slot: 0, item: item(1) },
        { slot: 1, item: null },
      ],
    })
    expect(state.equipmentOf(4)?.get(0)?.id).toBe(1)
    expect(state.equipmentOf(4)?.get(1)).toBeNull()

    state.setEquipment({ entityId: 4, equipment: [{ slot: 0, item: item(7) }] })
    expect(state.equipmentOf(4)?.get(0)?.id).toBe(7)

    state.setEquipment({ entityId: 4, equipment: [{ slot: 7, item: item(9) }] })
    expect(state.equipmentOf(4)?.size).toBe(3)
  })
})
