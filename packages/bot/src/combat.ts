import type { Vec3 } from "@dripleaf/protocol"
import { attackDamageModifier, type CombatEffectLevels } from "./effects"

export const DEFAULT_ATTACK_SPEED = 4

export const CRITICAL_DAMAGE_MULTIPLIER = 1.5

export const MIN_CRITICAL_ATTACK_STRENGTH = 0.9

export const SPRINT_KNOCKBACK_STRENGTH = 0.5
export const SPRINT_KNOCKBACK_LIFT = 0.1
export const SPRINT_SELF_SLOWDOWN = 0.6

export interface CombatState {
  ticksSinceLastAttack: number

  attackSpeed: number
}

export interface AttackStrengthWeapon {
  attackSpeed?: number
}

export function createCombatState(attackSpeed = DEFAULT_ATTACK_SPEED): CombatState {
  return { ticksSinceLastAttack: 0, attackSpeed }
}

export function attackStrengthDelay(attackSpeed = DEFAULT_ATTACK_SPEED): number {
  const speed = Number.isFinite(attackSpeed) && attackSpeed > 0 ? attackSpeed : DEFAULT_ATTACK_SPEED
  return 20 / Math.max(0.001, speed)
}

export function attackStrength(ticksSinceLastAttack: number, weapon?: number | AttackStrengthWeapon): number {
  if (!Number.isFinite(ticksSinceLastAttack)) return 0
  const attackSpeed = typeof weapon === "number" ? weapon : (weapon?.attackSpeed ?? DEFAULT_ATTACK_SPEED)
  const delay = attackStrengthDelay(attackSpeed)
  return Math.min(1, Math.max(0, (ticksSinceLastAttack + 0.5) / delay))
}

export function combatTick(state: CombatState): void {
  state.ticksSinceLastAttack += 1
}

export function canAttack(state: CombatState, minStrength = 1): boolean {
  return attackStrength(state.ticksSinceLastAttack, state.attackSpeed) >= minStrength
}

export function registerAttack(state: CombatState): void {
  state.ticksSinceLastAttack = 0
}

export function attackDamageScale(strength: number): number {
  const charge = Math.min(1, Math.max(0, strength))
  return 0.2 + charge * charge * 0.8
}

export function attackDamage(baseDamage: number, strength: number): number {
  return baseDamage * attackDamageScale(strength)
}

export interface CriticalHitConditions {
  onGround: boolean
  fallDistance: number
  sprinting: boolean
  attackStrength?: number
  inWater?: boolean
  onClimbable?: boolean
  inVehicle?: boolean
  hasBlindness?: boolean
}

export function isCriticalHit(conditions: CriticalHitConditions): boolean {
  return (
    (conditions.attackStrength ?? 1) > MIN_CRITICAL_ATTACK_STRENGTH &&
    conditions.fallDistance > 0 &&
    !conditions.onGround &&
    !conditions.sprinting &&
    conditions.inWater !== true &&
    conditions.onClimbable !== true &&
    conditions.inVehicle !== true &&
    conditions.hasBlindness !== true
  )
}

export function sprintKnockback(yawDegrees: number): Vec3 {
  const yaw = (yawDegrees * Math.PI) / 180
  return {
    x: -Math.sin(yaw) * SPRINT_KNOCKBACK_STRENGTH,
    y: SPRINT_KNOCKBACK_LIFT,
    z: Math.cos(yaw) * SPRINT_KNOCKBACK_STRENGTH,
  }
}

export function sprintSelfVelocity(velocity: Vec3): Vec3 {
  return {
    x: velocity.x * SPRINT_SELF_SLOWDOWN,
    y: velocity.y,
    z: velocity.z * SPRINT_SELF_SLOWDOWN,
  }
}

export interface AttackInput {
  state: CombatState

  baseDamage: number
  yaw: number
  conditions: CriticalHitConditions
  effects?: CombatEffectLevels
}

export interface AttackOutcome {
  strength: number
  damage: number
  critical: boolean

  targetKnockback: Vec3
}

export function resolveAttack(input: AttackInput): AttackOutcome {
  const strength = attackStrength(input.state.ticksSinceLastAttack, input.state.attackSpeed)
  const critical = isCriticalHit({ ...input.conditions, attackStrength: strength })
  // vanilla order: charge scale (and crit multiplier) apply to weapon
  // damage first, the flat strength/weakness modifier is added after
  const damage = Math.max(
    0,
    attackDamage(input.baseDamage, strength) * (critical ? CRITICAL_DAMAGE_MULTIPLIER : 1) +
      attackDamageModifier(input.effects),
  )

  const sprinting = input.conditions.sprinting && !critical
  const targetKnockback = sprinting ? sprintKnockback(input.yaw) : { x: 0, y: 0, z: 0 }

  registerAttack(input.state)
  return { strength, damage, critical, targetKnockback }
}
