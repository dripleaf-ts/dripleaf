import { MobEffects } from "@dripleaf/registry"

export interface TimedEffectLike {
  id: number
  amplifier: number
}

// effect ids are mob_effect registry indexes (0=speed, 1=slowness, ...);
// resolve through names so a scheme shift can't silently remap effects
export function movementLevelsForEffects(
  effects: Iterable<TimedEffectLike>,
  resolve: (id: number) => string | undefined = (id) => MobEffects.byId(id)?.name,
): MovementEffectLevels {
  const levels: MovementEffectLevels = {}
  for (const effect of effects) {
    switch (resolve(effect.id)) {
      case "speed":
        levels.speed = effect.amplifier
        break
      case "slowness":
        levels.slowness = effect.amplifier
        break
      case "jump_boost":
        levels.jumpBoost = effect.amplifier
        break
      case "levitation":
        levels.levitation = effect.amplifier
        break
      case "slow_falling":
        levels.slowFalling = true
        break
      case "dolphins_grace":
        levels.dolphinsGrace = true
        break
    }
  }
  return levels
}

export function combatLevelsForEffects(
  effects: Iterable<TimedEffectLike>,
  resolve: (id: number) => string | undefined = (id) => MobEffects.byId(id)?.name,
): CombatEffectLevels {
  const levels: CombatEffectLevels = {}
  for (const effect of effects) {
    switch (resolve(effect.id)) {
      case "strength":
        levels.strength = effect.amplifier
        break
      case "weakness":
        levels.weakness = effect.amplifier
        break
      case "regeneration":
        levels.regeneration = effect.amplifier
        break
      case "resistance":
        levels.resistance = effect.amplifier
        break
    }
  }
  return levels
}

export interface MovementEffectLevels {
  speed?: number
  slowness?: number
  jumpBoost?: number
  levitation?: number
  slowFalling?: boolean
  dolphinsGrace?: boolean
  depthStrider?: number
}

export interface MovementModifiers {
  speedMultiplier: number

  jumpBoost: number

  gravity: number

  levitation: number
  slowFalling: boolean
  dolphinsGrace: boolean

  waterEfficiency: number
}

export interface CombatEffectLevels {
  strength?: number
  weakness?: number
  regeneration?: number
  resistance?: number
}

export const DEFAULT_MOVEMENT_MODIFIERS: MovementModifiers = {
  speedMultiplier: 1,
  jumpBoost: 0,
  gravity: 0.08,
  levitation: 0,
  slowFalling: false,
  dolphinsGrace: false,
  waterEfficiency: 0,
}

// amplifiers are unsigned bytes on the wire; clamp negatives from local
// callers so they behave as the absent/zero case instead of inverting
const amp = (value: number | undefined): number | undefined => (value === undefined ? undefined : Math.max(0, value))

export function computeMovementModifiers(effects: MovementEffectLevels = {}): MovementModifiers {
  const speedAmp = amp(effects.speed)
  const slownessAmp = amp(effects.slowness)
  const jumpAmp = amp(effects.jumpBoost)
  const levitationAmp = amp(effects.levitation)
  const speed = speedAmp === undefined ? 1 : 1 + 0.2 * (speedAmp + 1)
  const slowness = slownessAmp === undefined ? 1 : Math.max(0, 1 - 0.15 * (slownessAmp + 1))

  return {
    speedMultiplier: speed * slowness,
    jumpBoost: jumpAmp === undefined ? 0 : 0.1 * (jumpAmp + 1),
    gravity: effects.slowFalling ? 0.01 : 0.08,
    levitation: levitationAmp === undefined ? 0 : levitationAmp + 1,
    slowFalling: effects.slowFalling === true,
    dolphinsGrace: effects.dolphinsGrace === true,
    waterEfficiency: effects.depthStrider === undefined ? 0 : Math.min(1, Math.max(0, effects.depthStrider) / 3),
  }
}

export function attackDamageModifier(effects: CombatEffectLevels = {}): number {
  const strengthAmp = amp(effects.strength)
  const weaknessAmp = amp(effects.weakness)
  const strength = strengthAmp === undefined ? 0 : 3 * (strengthAmp + 1)
  const weakness = weaknessAmp === undefined ? 0 : 4 * (weaknessAmp + 1)
  return strength - weakness
}

export function resistanceMultiplier(amplifier?: number): number {
  const value = amp(amplifier)
  if (value === undefined) return 1
  return Math.max(0, 1 - 0.2 * (value + 1))
}

export function regenerationIntervalTicks(amplifier?: number): number {
  const value = amp(amplifier)
  if (value === undefined) return Infinity
  const interval = 50 >> value
  return interval > 0 ? interval : 1
}
