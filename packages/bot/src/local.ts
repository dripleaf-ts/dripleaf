import { Emitter } from "@dripleaf/client"
import {
  blockByName,
  blockByStateId,
  DataComponentPatch,
  ENTITY_TYPE_NAMES,
  ItemStack,
  itemName,
  type ChunkData,
  type NbtValue,
  type UpdateLight,
  type Vec3,
} from "@dripleaf/protocol"
import { Chunk } from "./chunk"
import {
  DEFAULT_ATTACK_SPEED,
  canAttack,
  combatTick,
  createCombatState,
  resolveAttack,
  sprintSelfVelocity,
  type AttackOutcome,
  type CombatState,
} from "./combat"
import {
  combatLevelsForEffects,
  computeMovementModifiers,
  movementLevelsForEffects,
  regenerationIntervalTicks,
  resistanceMultiplier,
  type CombatEffectLevels,
  type MovementEffectLevels,
} from "./effects"
import { defaultControls, Physics, type Controls, type PushableEntity } from "./physics"
import { World, type Block, type BlockEntity } from "./world"

export type LocalControlName = keyof Controls

const PLAYER_ENTITY_TYPE = Math.max(0, ENTITY_TYPE_NAMES.indexOf("player"))

const PLAYER_SLOTS = 46

export interface LocalClientOptions {
  world?: World
  physics?: Physics

  tickRate?: number
  health?: number
  maxHealth?: number

  entityId?: number

  baseDamage?: number
}

export interface LocalEntityOptions {
  id?: number
  uuid?: string

  type?: number
  name?: string
  position: Vec3
  velocity?: Vec3
  yaw?: number
  pitch?: number
  width?: number
  height?: number
  health?: number
  maxHealth?: number
  pushable?: boolean
}

export interface LocalEntity {
  id: number
  uuid?: string
  type: number
  name?: string
  position: Vec3
  velocity: Vec3
  yaw: number
  pitch: number

  width: number

  height: number
  health: number
  maxHealth: number
  dead: boolean
  pushable: boolean
}

function cloneLocalEntity(entity: LocalEntity): LocalEntity {
  return { ...entity, position: { ...entity.position }, velocity: { ...entity.velocity } }
}

function cloneStack(item: ItemStack | null): ItemStack | null {
  return item
    ? new ItemStack(
        item.id,
        item.count,
        item.patch
          ? new DataComponentPatch(new Map(item.patch.added), new Set(item.patch.removed))
          : new DataComponentPatch(),
      )
    : null
}

export interface LocalEffect {
  id: number
  amplifier: number

  duration: number
}

export interface LocalEvents {
  tick: { tick: number; position: Vec3; onGround: boolean }
  respawn: { position: Vec3 }
  error: Error
  move: { position: Vec3; velocity: Vec3; onGround: boolean }
  blockChange: { position: Vec3; stateId: number; name: string; previous: number | null }
  death: { position: Vec3 }
  chunkLoad: { x: number; z: number }
  chunkUnload: { x: number; z: number }
  entitySpawn: LocalEntity
  entityRemove: { id: number }
  entityDeath: { id: number; killer: number | null }
  attack: { target: number; outcome: AttackOutcome }
  effectChange: { id: number; amplifier: number | null }
}

export class LocalClient {
  world: World
  physics: Physics
  readonly controls: Controls = defaultControls()
  readonly events = new Emitter<LocalEvents>()
  readonly tickRate: number
  readonly combat: CombatState = createCombatState()

  health: number
  readonly maxHealth: number
  dead = false
  entityId: number
  baseDamage: number

  readonly entities = new Map<number, LocalEntity>()

  readonly inventory = {
    slots: Array<ItemStack | null>(PLAYER_SLOTS).fill(null) as (ItemStack | null)[],
    selectedSlot: 0,
  }

  readonly attributes = new Map<string, number>()

  readonly effects = new Map<number, LocalEffect>()

  tick = 0
  running = false
  paused = false

  private timer?: ReturnType<typeof setInterval>
  private regenTicks = 0

  constructor(options: LocalClientOptions = {}) {
    if (options.world && options.physics && options.physics.world !== options.world) {
      throw new Error("options.world and options.physics.world must be the same World instance")
    }
    this.world = options.world ?? options.physics?.world ?? new World()
    this.physics = options.physics ?? new Physics(this.world)
    this.tickRate = options.tickRate ?? 20
    if (!Number.isFinite(this.tickRate) || !(this.tickRate > 0)) throw new Error("tickRate must be greater than zero")
    this.maxHealth = options.maxHealth ?? 20
    this.health = Math.max(0, Math.min(options.health ?? this.maxHealth, this.maxHealth))
    this.entityId = options.entityId ?? 0
    this.baseDamage = options.baseDamage ?? 1
  }

  get position(): Vec3 {
    return this.physics.position
  }

  set position(value: Vec3) {
    this.physics.teleport(value)
  }

  get velocity(): Vec3 {
    return this.physics.velocity
  }

  set velocity(value: Vec3) {
    this.physics.velocity = { ...value }
  }

  get yaw(): number {
    return this.physics.yaw
  }

  set yaw(value: number) {
    this.physics.yaw = value
  }

  get pitch(): number {
    return this.physics.pitch
  }

  set pitch(value: number) {
    this.physics.pitch = value
  }

  get onGround(): boolean {
    return this.physics.onGround
  }

  setControlState(name: LocalControlName, state: boolean): void {
    this.controls[name] = state
  }

  clearControls(): void {
    const controls = this.controls
    controls.forward = false
    controls.backward = false
    controls.left = false
    controls.right = false
    controls.jump = false
    controls.sprint = false
    controls.sneak = false
  }

  look(yaw: number, pitch: number): void {
    this.physics.yaw = yaw
    this.physics.pitch = Math.max(-90, Math.min(90, pitch))
  }

  lookAt(target: Vec3): void {
    const eye = this.physics.position
    const dx = target.x - eye.x
    const dy = target.y - (eye.y + 1.62)
    const dz = target.z - eye.z
    const horizontal = Math.hypot(dx, dz)
    if (horizontal > 0) this.physics.yaw = (Math.atan2(-dx, dz) * 180) / Math.PI
    this.physics.pitch =
      horizontal === 0 && dy === 0 ? this.physics.pitch : (-Math.atan2(dy, horizontal) * 180) / Math.PI
  }

  start(): void {
    if (this.timer) return
    this.running = true
    this.paused = false
    this.timer = setInterval(() => {
      try {
        this.tickOnce()
      } catch (error) {
        this.events.emit("error", error as Error)
      }
    }, 1000 / this.tickRate)
  }

  pause(): void {
    if (!this.running) return
    this.clearTimer()
    this.paused = true
  }

  stop(): void {
    this.clearTimer()
    this.running = false
    this.paused = false
  }

  tickOnce(): void {
    if (this.dead) {
      this.tick++
      this.events.emit("tick", {
        tick: this.tick,
        position: { ...this.physics.position },
        onGround: this.physics.onGround,
      })
      return
    }
    const before = { ...this.physics.position }
    const wasGrounded = this.physics.onGround

    this.refreshModifiers()
    this.physics.tick(this.controls)
    this.pushEntities()
    combatTick(this.combat)
    this.tickEffects()
    this.tick++

    const fallDamage = this.physics.fallDamage * (this.attributes.get("fall_damage_multiplier") ?? 1)
    if (fallDamage > 0) this.damage(fallDamage)

    const position = this.physics.position
    if (
      position.x !== before.x ||
      position.y !== before.y ||
      position.z !== before.z ||
      this.physics.onGround !== wasGrounded
    ) {
      this.events.emit("move", {
        position: { ...position },
        velocity: { ...this.physics.velocity },
        onGround: this.physics.onGround,
      })
    }
    this.events.emit("tick", { tick: this.tick, position: { ...position }, onGround: this.physics.onGround })
  }

  attachWorld(world: World): void {
    const old = this.physics
    const next = new Physics(world)
    next.position = { ...old.position }
    next.velocity = { ...old.velocity }
    next.yaw = old.yaw
    next.pitch = old.pitch
    next.onGround = old.onGround
    next.horizontalCollision = old.horizontalCollision
    next.fallDistance = old.fallDistance
    next.fallFlying = old.fallFlying
    next.fastLava = old.fastLava
    next.waterPushFactor = old.waterPushFactor
    next.lavaPushFactor = old.lavaPushFactor
    next.inWater = old.inWater
    next.inLava = old.inLava
    next.waterHeight = old.waterHeight
    next.lavaHeight = old.lavaHeight
    next.onClimbable = old.onClimbable
    next.stepHeight = old.stepHeight
    next.gravity = old.gravity
    next.jumpVelocity = old.jumpVelocity
    next.modifiers = { ...old.modifiers }
    this.world = world
    this.physics = next
  }

  loadChunk(packet: ChunkData): Chunk {
    const chunk = this.world.loadChunk(packet)
    this.events.emit("chunkLoad", { x: packet.x, z: packet.z })
    return chunk
  }

  unloadChunk(x: number, z: number): void {
    this.world.unloadChunk(x, z)
    this.events.emit("chunkUnload", { x, z })
  }

  applyChunkBiomes(packet: { chunks: { x: number; z: number; buffer: Uint8Array }[] }): void {
    this.world.applyChunkBiomes(packet)
  }

  getBiome(x: number, y: number, z: number): number | null {
    return this.world.getBiome(x, y, z)
  }

  applyLightUpdate(packet: UpdateLight): void {
    this.world.applyLightUpdate(packet)
  }

  getSkyLight(x: number, y: number, z: number): number | null {
    return this.world.getSkyLight(x, y, z)
  }

  getBlockLight(x: number, y: number, z: number): number | null {
    return this.world.getBlockLight(x, y, z)
  }

  getLightLevel(x: number, y: number, z: number): number | null {
    return this.world.getLightLevel(x, y, z)
  }

  getBlockEntity(x: number, y: number, z: number): BlockEntity | null {
    return this.world.getBlockEntity(x, y, z)
  }

  setBlockEntity(packet: { position: Vec3; type: number; nbt: NbtValue }): BlockEntity | null {
    return this.world.setBlockEntity(packet)
  }

  removeBlockEntity(x: number, y: number, z: number): void {
    this.world.removeBlockEntity(x, y, z)
  }

  setBlock(x: number, y: number, z: number, block: number | string): void {
    const stateId = typeof block === "string" ? resolveStateId(block) : block
    const previous = this.world.getBlock(x, y, z)?.stateId ?? null
    this.ensureChunk(x, z)
    this.world.setBlockState(x, y, z, stateId)
    const name = blockNameOf(stateId)
    this.events.emit("blockChange", { position: { x, y, z }, stateId, name, previous })
  }

  getBlock(x: number, y: number, z: number): Block | null {
    return this.world.getBlock(x, y, z)
  }

  teleport(position: Vec3): void {
    this.physics.teleport(position)
  }

  spawnEntity(options: LocalEntityOptions): LocalEntity {
    const id = options.id ?? this.nextEntityId()
    if (options.id !== undefined && this.entities.has(id)) this.removeEntity(id)
    const entity: LocalEntity = {
      id,
      uuid: options.uuid,
      type: options.type ?? PLAYER_ENTITY_TYPE,
      name: options.name,
      position: { ...options.position },
      velocity: { ...(options.velocity ?? { x: 0, y: 0, z: 0 }) },
      yaw: options.yaw ?? 0,
      pitch: options.pitch ?? 0,
      width: options.width ?? 0.6,
      height: options.height ?? 1.8,
      health: options.health ?? 20,
      maxHealth: options.maxHealth ?? 20,
      dead: false,
      pushable: options.pushable ?? true,
    }
    this.entities.set(id, entity)
    // the returned entity is a live handle; event payloads are copies so
    // listeners can't corrupt tracked state by mutating what they receive
    this.events.emit("entitySpawn", cloneLocalEntity(entity))
    return entity
  }

  spawnPlayer(position: Vec3, options: Omit<LocalEntityOptions, "position" | "type"> = {}): LocalEntity {
    return this.spawnEntity({ type: PLAYER_ENTITY_TYPE, width: 0.6, height: 1.8, ...options, position })
  }

  removeEntity(id: number): boolean {
    if (!this.entities.delete(id)) return false
    this.events.emit("entityRemove", { id })
    return true
  }

  entity(id: number): LocalEntity | undefined {
    return this.entities.get(id)
  }

  moveEntity(id: number, position: Vec3, velocity?: Vec3): void {
    const entity = this.entities.get(id)
    if (!entity) return
    entity.position = { ...position }
    if (velocity) entity.velocity = { ...velocity }
  }

  setEntityVelocity(id: number, velocity: Vec3): void {
    const entity = this.entities.get(id)
    if (entity) entity.velocity = { ...velocity }
  }

  damageEntity(id: number, amount: number, killer: number | null = null): number {
    if (!Number.isFinite(amount)) throw new RangeError(`damage amount must be finite, got ${amount}`)
    const entity = this.entities.get(id)
    if (!entity || entity.dead || amount <= 0) return entity?.health ?? 0
    entity.health = Math.max(0, entity.health - amount)
    if (entity.health === 0) {
      entity.dead = true
      entity.velocity = { x: 0, y: 0, z: 0 }
      this.events.emit("entityDeath", { id, killer })
    }
    return entity.health
  }

  canAttack(minStrength = 1): boolean {
    return canAttack(this.combat, minStrength)
  }

  attack(entityId: number): AttackOutcome | null {
    if (this.dead) return null
    const target = this.entities.get(entityId)
    if (!target || target.dead || entityId === this.entityId) return null

    const outcome = resolveAttack({
      state: this.combat,
      baseDamage: this.attributes.get("attack_damage") ?? this.baseDamage,
      yaw: this.physics.yaw,
      conditions: {
        onGround: this.physics.onGround,
        fallDistance: this.physics.fallDistance,
        sprinting: this.controls.sprint,
        inWater: this.physics.inWater,
        onClimbable: this.physics.onClimbable,
        hasBlindness: this.effects.has(14),
      },
      effects: this.combatEffectLevels(),
    })

    target.velocity.x += outcome.targetKnockback.x
    target.velocity.y += outcome.targetKnockback.y
    target.velocity.z += outcome.targetKnockback.z
    this.damageEntity(target.id, outcome.damage, this.entityId)
    if (this.controls.sprint && !outcome.critical) this.physics.velocity = sprintSelfVelocity(this.physics.velocity)
    this.events.emit("attack", { target: target.id, outcome })
    return outcome
  }

  get heldItem(): ItemStack | null {
    return cloneStack(this.inventory.slots[36 + this.inventory.selectedSlot] ?? null)
  }

  get heldItemName(): string | null {
    const item = this.heldItem
    return item ? (itemName(item.id) ?? null) : null
  }

  selectSlot(slot: number): void {
    if (!Number.isInteger(slot) || slot < 0 || slot > 8) throw new Error("hotbar slot must be 0..8")
    this.inventory.selectedSlot = slot
  }

  setSlot(slot: number, item: ItemStack | null): void {
    if (!Number.isInteger(slot) || slot < 0 || slot >= PLAYER_SLOTS) throw new Error("slot must be 0..45")
    // store a copy so caller-side mutation (or sharing one stack between
    // clients) can't alias internal state
    this.inventory.slots[slot] = cloneStack(item)
  }

  setHeldItem(item: ItemStack | null): void {
    this.setSlot(36 + this.inventory.selectedSlot, item)
  }

  setEffect(id: number, amplifier = 0, duration = Infinity): void {
    if (!Number.isInteger(amplifier) || amplifier < 0)
      throw new RangeError(`amplifier must be a non-negative integer, got ${amplifier}`)
    if (!(duration > 0)) throw new RangeError(`duration must be positive, got ${duration}`)
    this.effects.set(id, { id, amplifier, duration })
    this.events.emit("effectChange", { id, amplifier })
  }

  removeEffect(id: number): void {
    if (this.effects.delete(id)) this.events.emit("effectChange", { id, amplifier: null })
  }

  getEffect(id: number): LocalEffect | undefined {
    const effect = this.effects.get(id)
    return effect ? { ...effect } : undefined
  }

  setAttribute(name: string, value: number): void {
    if (!Number.isFinite(value)) throw new RangeError(`attribute ${name} must be finite, got ${value}`)
    this.attributes.set(name, value)
    if (name === "attack_speed") this.combat.attackSpeed = value > 0 ? value : DEFAULT_ATTACK_SPEED
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name)
  }

  getAttribute(name: string): number | undefined {
    return this.attributes.get(name)
  }

  damage(amount: number): void {
    if (!Number.isFinite(amount)) throw new RangeError(`damage amount must be finite, got ${amount}`)
    if (amount <= 0 || this.dead) return
    const resistance = this.effects.get(10)?.amplifier
    const applied = amount * resistanceMultiplier(resistance)
    this.health = Math.max(0, this.health - applied)
    if (this.health === 0) {
      this.dead = true
      this.events.emit("death", { position: { ...this.physics.position } })
    }
  }

  respawn(): void {
    if (!this.dead) return
    this.dead = false
    this.health = this.maxHealth
    this.effects.clear()
    this.physics.velocity = { x: 0, y: 0, z: 0 }
    this.events.emit("respawn", { position: { ...this.physics.position } })
  }

  heal(amount: number): void {
    if (!Number.isFinite(amount)) throw new RangeError(`heal amount must be finite, got ${amount}`)
    if (amount <= 0) return
    this.health = Math.min(this.maxHealth, this.health + amount)
    if (this.health > 0) this.dead = false
  }

  protected ensureChunk(x: number, z: number): void {
    const cx = x >> 4
    const cz = z >> 4
    const key = `${cx},${cz}`
    if (!this.world.chunks.has(key)) {
      this.world.chunks.set(key, new Chunk(cx, cz, [], this.world.minY, this.world.height))
    }
  }

  private pushEntities(): void {
    if (this.entities.size === 0) return
    const pushables: PushableEntity[] = []
    for (const entity of this.entities.values()) {
      if (entity.dead) continue
      pushables.push({
        id: entity.id,
        position: entity.position,
        velocity: entity.velocity,
        width: entity.width,
        height: entity.height,
        pushable: entity.pushable,
      })
    }
    const pushed = this.physics.applyEntityPushing(
      this.physics.position,
      this.physics.velocity,
      pushables,
      this.entityId,
    )
    this.physics.velocity.x = pushed.x
    this.physics.velocity.z = pushed.z
  }

  private effectModifierKey = ""

  private refreshModifiers(): void {
    // only recompute when effects/attributes changed, so manual tweaks to
    // physics.modifiers aren't wiped every tick
    const key = JSON.stringify(this.movementEffectLevels()) + "|" + this.attributes.get("movement_speed")
    if (key !== this.effectModifierKey) {
      this.effectModifierKey = key
      const modifiers = computeMovementModifiers(this.movementEffectLevels())
      const movementSpeed = this.attributes.get("movement_speed")
      if (movementSpeed !== undefined) {
        // vanilla movement_speed is an absolute attribute (base 0.1)
        modifiers.speedMultiplier *= movementSpeed / 0.1
      }
      this.physics.modifiers = modifiers
    }
    this.combat.attackSpeed = this.attributes.get("attack_speed") ?? DEFAULT_ATTACK_SPEED
  }

  private movementEffectLevels(): MovementEffectLevels {
    return movementLevelsForEffects(this.effects.values())
  }

  private combatEffectLevels(): CombatEffectLevels {
    return combatLevelsForEffects(this.effects.values())
  }

  private tickEffects(): void {
    for (const [id, effect] of this.effects) {
      if (!Number.isFinite(effect.duration)) continue
      effect.duration -= 1
      if (effect.duration <= 0) {
        this.effects.delete(id)
        this.events.emit("effectChange", { id, amplifier: null })
      }
    }

    const regeneration = this.effects.get(9)
    if (!regeneration || this.dead) {
      this.regenTicks = 0
      return
    }
    const interval = regenerationIntervalTicks(regeneration.amplifier)
    this.regenTicks += 1
    if (this.regenTicks >= interval) {
      this.regenTicks = 0
      this.heal(1)
    }
  }

  private entityIdCounter = 1

  private nextEntityId(): number {
    // monotonic: never reuse a freed id within the session
    let id = this.entityIdCounter++
    while (id === this.entityId || this.entities.has(id)) id = this.entityIdCounter++
    return id
  }

  private clearTimer(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = undefined
  }
}

function resolveStateId(block: string): number {
  const name = block.startsWith("minecraft:") ? block.slice(10) : block
  const base = name.includes("[") ? name.slice(0, name.indexOf("[")) : name
  const range = blockByName(base)
  if (!range) throw new Error(`unknown block: ${block}`)
  return range.min
}

function blockNameOf(stateId: number): string {
  return blockByStateId(stateId)?.name ?? "unknown"
}
