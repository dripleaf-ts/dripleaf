import type { ItemStack } from "@dripleaf/protocol"
import type {
  PlayClientboundRemoveMobEffectPacket,
  PlayClientboundSetEquipmentPacket,
  PlayClientboundUpdateAttributesPacket,
  PlayClientboundUpdateMobEffectPacket,
} from "@dripleaf/protocol"

export type AttributesPacket = PlayClientboundUpdateAttributesPacket["data"]
export type EffectPacket = PlayClientboundUpdateMobEffectPacket["data"]
export type RemoveEffectPacket = PlayClientboundRemoveMobEffectPacket["data"]
export type EquipmentPacket = PlayClientboundSetEquipmentPacket["data"]

export interface AttributeModifier {
  id: string
  amount: number

  operation: number
}

export interface AttributeValue {
  base: number
  modifiers: ReadonlyMap<string, AttributeModifier>
}

export interface MobEffect {
  id: number
  amplifier: number
  // ticks remaining; Infinity for the wire's -1 (INFINITE_DURATION)
  duration: number
  ambient: boolean
  showParticles: boolean
  showIcon: boolean
  blend: boolean
}

const decodeEffect = (p: EffectPacket): MobEffect => ({
  id: p.effect,
  amplifier: p.amplifier,
  duration: p.duration < 0 ? Infinity : p.duration,
  ambient: (p.flags & 1) !== 0,
  showParticles: (p.flags & 2) !== 0,
  showIcon: (p.flags & 4) !== 0,
  blend: (p.flags & 8) !== 0,
})

export class EntityState {
  private readonly attributeState = new Map<number, Map<number, AttributeValue>>()
  private readonly effectState = new Map<number, Map<number, MobEffect>>()
  private readonly equipmentState = new Map<number, Map<number, ItemStack | null>>()

  get attributes(): ReadonlyMap<number, ReadonlyMap<number, AttributeValue>> {
    return this.attributeState
  }
  get effects(): ReadonlyMap<number, ReadonlyMap<number, MobEffect>> {
    return this.effectState
  }
  get equipment(): ReadonlyMap<number, ReadonlyMap<number, ItemStack | null>> {
    return this.equipmentState
  }

  updateAttributes(p: AttributesPacket): void {
    let attributes = this.attributeState.get(p.entityId)
    if (!attributes) {
      attributes = new Map()
      this.attributeState.set(p.entityId, attributes)
    }
    for (const snapshot of p.values) {
      attributes.set(snapshot.attribute, {
        base: snapshot.base,
        modifiers: new Map(snapshot.modifiers.map((modifier) => [modifier.id, modifier])),
      })
    }
  }

  updateEffect(p: EffectPacket): void {
    let effects = this.effectState.get(p.entityId)
    if (!effects) {
      effects = new Map()
      this.effectState.set(p.entityId, effects)
    }
    effects.set(p.effect, decodeEffect(p))
  }

  entityEffect(p: EffectPacket): void {
    this.updateEffect(p)
  }

  removeEffect(p: RemoveEffectPacket): void {
    this.effectState.get(p.entityId)?.delete(p.effect)
  }

  setEquipment(p: EquipmentPacket): void {
    let slots = this.equipmentState.get(p.entityId)
    if (!slots) {
      slots = new Map()
      this.equipmentState.set(p.entityId, slots)
    }
    for (const entry of p.equipment) slots.set(entry.slot, entry.item)
  }

  clear(): void {
    this.attributeState.clear()
    this.effectState.clear()
    this.equipmentState.clear()
  }

  removeEntity(entityId: number): void {
    this.attributeState.delete(entityId)
    this.effectState.delete(entityId)
    this.equipmentState.delete(entityId)
  }

  attribute(entityId: number, attributeId: number): AttributeValue | undefined {
    return this.attributeState.get(entityId)?.get(attributeId)
  }

  effectiveAttribute(entityId: number, attributeId: number): number | undefined {
    const attribute = this.attribute(entityId, attributeId)
    if (!attribute) return undefined
    const modifiers = [...attribute.modifiers.values()]
    let value = attribute.base
    for (const modifier of modifiers) if (modifier.operation === 0) value += modifier.amount
    for (const modifier of modifiers) if (modifier.operation === 1) value += attribute.base * modifier.amount
    for (const modifier of modifiers) if (modifier.operation === 2) value *= 1 + modifier.amount
    return value
  }

  effect(entityId: number, effectId: number): MobEffect | undefined {
    return this.effectState.get(entityId)?.get(effectId)
  }

  activeEffects(entityId: number): MobEffect[] {
    return [...(this.effectState.get(entityId)?.values() ?? [])]
  }

  equipmentOf(entityId: number): ReadonlyMap<number, ItemStack | null> | undefined {
    return this.equipmentState.get(entityId)
  }
}
