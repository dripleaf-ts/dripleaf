import { describe, expect, test } from "bun:test"
import { Physics, type PushableEntity } from "../packages/bot/src/physics"
import {
  attackDamage,
  attackDamageScale,
  attackStrength,
  attackStrengthDelay,
  canAttack,
  combatTick,
  createCombatState,
  isCriticalHit,
  resolveAttack,
  sprintKnockback,
  sprintSelfVelocity,
} from "../packages/bot/src/combat"
import { attackDamageModifier, regenerationIntervalTicks, resistanceMultiplier } from "../packages/bot/src/effects"

const physics = () => new Physics(null as never)
const entity = (overrides: Partial<PushableEntity> & { id: number }): PushableEntity => ({
  position: { x: 0, y: 0, z: 0 },
  width: 0.6,
  height: 1.8,
  velocity: { x: 0, y: 0, z: 0 },
  ...overrides,
})

describe("entity pushing", () => {
  test("an overlapping entity gets shoved apart, self included", () => {
    const self = { x: 0, y: 0, z: 0 }
    const other = entity({ id: 2, position: { x: 0.2, y: 0, z: 0 } })

    const velocity = physics().applyEntityPushing(self, { x: 0, y: 0, z: 0 }, [other], 1)

    expect(velocity.x).toBeCloseTo(-Math.sqrt(0.2) * 0.05)
    expect(velocity.z).toBe(0)
    expect(other.velocity!.x).toBeCloseTo(Math.sqrt(0.2) * 0.05)
  })

  test("non-overlapping entities are left alone", () => {
    const other = entity({ id: 2, position: { x: 3, y: 0, z: 0 } })

    const velocity = physics().applyEntityPushing({ x: 0, y: 0, z: 0 }, { x: 0.1, y: 0, z: 0.2 }, [other], 1)

    expect(velocity).toEqual({ x: 0.1, y: 0, z: 0.2 })
    expect(other.velocity).toEqual({ x: 0, y: 0, z: 0 })
  })

  test("entities stacked exactly on top of each other separate deterministically", () => {
    const other = entity({ id: 2, position: { x: 0, y: 0, z: 0 } })

    const velocity = physics().applyEntityPushing({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, [other], 1)

    expect(Math.abs(velocity.x)).toBeCloseTo(0.05)
    expect(other.velocity!.x).toBeCloseTo(-velocity.x)
  })

  test("multiple entities each push, and the self id is skipped", () => {
    const right = entity({ id: 2, position: { x: 0.2, y: 0, z: 0 } })
    const back = entity({ id: 3, position: { x: 0, y: 0, z: 0.2 } })
    const shadow = entity({ id: 1, position: { x: 0, y: 0, z: 0 } })

    const velocity = physics().applyEntityPushing({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, [right, back, shadow], 1)

    expect(velocity.x).toBeCloseTo(-Math.sqrt(0.2) * 0.05)
    expect(velocity.z).toBeCloseTo(-Math.sqrt(0.2) * 0.05)
    expect(shadow.velocity).toEqual({ x: 0, y: 0, z: 0 })
  })

  test("vertical overlap is required and pushable=false is ignored", () => {
    const above = entity({ id: 2, position: { x: 0.1, y: 5, z: 0 } })
    const spectator = entity({ id: 3, position: { x: 0.1, y: 0, z: 0 }, pushable: false })

    const velocity = physics().applyEntityPushing({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, [above, spectator], 1)

    expect(velocity).toEqual({ x: 0, y: 0, z: 0 })
  })
})

describe("attack charge", () => {
  test("charge fills over 5 ticks at attack speed 4", () => {
    expect(attackStrengthDelay(4)).toBe(5)
    expect(attackStrength(0)).toBeCloseTo(0.1)
    expect(attackStrength(2)).toBeCloseTo(0.5)
    expect(attackStrength(4)).toBeCloseTo(0.9)
    expect(attackStrength(5)).toBe(1)
    expect(attackStrength(20)).toBe(1)
  })

  test("weapon attack speed shortens or lengthens the delay", () => {
    expect(attackStrength(4, { attackSpeed: 8 })).toBe(1)
    expect(attackStrength(4, 1.6)).toBeCloseTo((4.5 * 1.6) / 20)
  })

  test("canAttack waits for a full bar by default and the crit threshold on request", () => {
    const state = createCombatState()
    expect(canAttack(state)).toBe(false)
    combatTick(state)
    combatTick(state)
    combatTick(state)
    combatTick(state)
    expect(canAttack(state, 0.9)).toBe(true)
    expect(canAttack(state)).toBe(false)
    combatTick(state)
    expect(canAttack(state)).toBe(true)
  })
})

describe("attack damage", () => {
  test("damage scaling follows 0.2 + charge^2 * 0.8", () => {
    expect(attackDamageScale(0)).toBeCloseTo(0.2)
    expect(attackDamageScale(0.5)).toBeCloseTo(0.4)
    expect(attackDamageScale(1)).toBe(1)
    expect(attackDamage(8, 0.5)).toBeCloseTo(3.2)
  })

  test("strength and weakness change the base damage in opposite directions", () => {
    expect(attackDamageModifier({ strength: 0 })).toBe(3)
    expect(attackDamageModifier({ weakness: 0 })).toBe(-4)
    expect(attackDamageModifier({ strength: 1, weakness: 0 })).toBe(6 - 4)
    expect(attackDamageModifier()).toBe(0)
  })
})

describe("critical hits", () => {
  const base = { onGround: false, fallDistance: 0.5, sprinting: false }

  test("a charged falling hit crits", () => {
    expect(isCriticalHit(base)).toBe(true)
  })

  test("no crit while grounded, rising, sprinting, or under-charged", () => {
    expect(isCriticalHit({ ...base, onGround: true })).toBe(false)
    expect(isCriticalHit({ ...base, fallDistance: 0 })).toBe(false)
    expect(isCriticalHit({ ...base, sprinting: true })).toBe(false)
    expect(isCriticalHit({ ...base, attackStrength: 0.9 })).toBe(false)
    expect(isCriticalHit({ ...base, inWater: true })).toBe(false)
    expect(isCriticalHit({ ...base, hasBlindness: true })).toBe(false)
  })

  test("resolveAttack applies 1.5x and resets the cooldown", () => {
    const state = { ticksSinceLastAttack: 10, attackSpeed: 4 }
    const result = resolveAttack({
      state,
      baseDamage: 8,
      yaw: 0,
      conditions: base,
    })

    expect(result.strength).toBe(1)
    expect(result.critical).toBe(true)
    expect(result.damage).toBeCloseTo(12)
    expect(state.ticksSinceLastAttack).toBe(0)
  })
})

describe("sprint knockback", () => {
  test("pushes the target forward and up, then slows the attacker", () => {
    const knockback = sprintKnockback(0)
    expect(knockback.x).toBeCloseTo(0)
    expect(knockback.y).toBeCloseTo(0.1)
    expect(knockback.z).toBeCloseTo(0.5)

    const sideways = sprintKnockback(90)
    expect(sideways.x).toBeCloseTo(-0.5)
    expect(sideways.z).toBeCloseTo(0)

    expect(sprintSelfVelocity({ x: 1, y: 0.2, z: -2 })).toEqual({ x: 0.6, y: 0.2, z: -1.2 })
  })

  test("sprint hits knock back, crits do not", () => {
    const sprinting = resolveAttack({
      state: { ticksSinceLastAttack: 10, attackSpeed: 4 },
      baseDamage: 5,
      yaw: 0,
      conditions: { onGround: true, fallDistance: 0, sprinting: true },
    })
    expect(sprinting.critical).toBe(false)
    expect(sprinting.targetKnockback.z).toBeCloseTo(0.5)
  })
})

describe("combat effects", () => {
  test("resistance gives 20% per level and stops at zero", () => {
    expect(resistanceMultiplier()).toBe(1)
    expect(resistanceMultiplier(0)).toBeCloseTo(0.8)
    expect(resistanceMultiplier(2)).toBeCloseTo(0.4)
    expect(resistanceMultiplier(10)).toBe(0)
  })

  test("regeneration heals faster per level", () => {
    expect(regenerationIntervalTicks()).toBe(Infinity)
    expect(regenerationIntervalTicks(0)).toBe(50)
    expect(regenerationIntervalTicks(1)).toBe(25)
    expect(regenerationIntervalTicks(4)).toBe(3)
    expect(regenerationIntervalTicks(10)).toBe(1)
  })
})
