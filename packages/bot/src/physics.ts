import { BlockStates, type Vec3 } from "@dripleaf/protocol"
import { DEFAULT_MOVEMENT_MODIFIERS, type MovementModifiers } from "./effects"
import { fluidFromBlock, type Fluid } from "./fluids"
import type { Block, World } from "./world"

export interface Controls {
  forward: boolean
  backward: boolean
  left: boolean
  right: boolean
  jump: boolean
  sprint: boolean
  sneak: boolean
}

export const defaultControls = (): Controls => ({
  forward: false,
  backward: false,
  left: false,
  right: false,
  jump: false,
  sprint: false,
  sneak: false,
})

const HALF_WIDTH = 0.3
const HEIGHT = 1.8
const EPSILON = 1e-4

const CLIMBING_SPEED = 0.15

const CLIMB_UP_SPEED = 0.2

const CLIMBABLE_BLOCKS = new Set([
  "ladder",
  "vine",
  "scaffolding",
  "cave_vines",
  "cave_vines_plant",
  "twisting_vines",
  "twisting_vines_plant",
  "weeping_vines",
  "weeping_vines_plant",
])

const AIR_BLOCKS = new Set(["air", "cave_air", "void_air"])

const DEFAULT_WATER_PUSH = 0.014
const DEFAULT_LAVA_PUSH = 0.0023333333333333335

const FAST_LAVA_PUSH = 0.007

export interface PhysicsOptions {
  fastLava?: boolean

  waterPushFactor?: number

  lavaPushFactor?: number
}

const EMPTY_FLUID: Fluid = { kind: "empty", height: 0, waterlogged: false, falling: false }

function baseName(name: string): string {
  const value = name.startsWith("minecraft:") ? name.slice(10) : name
  const start = value.indexOf("[")
  return start < 0 ? value : value.slice(0, start)
}

function fluidAtBlock(world: World, x: number, y: number, z: number): Fluid {
  const block = world.getBlock(x, y, z)
  return block ? fluidFromBlock(block) : EMPTY_FLUID
}

const HORIZONTAL: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

function blocksMotion(block: Block | null): boolean {
  if (!block) return false
  const name = baseName(block.name)
  if (AIR_BLOCKS.has(name) || name === "cobweb" || name === "bamboo_sapling") return false
  return block.solid
}

function isFaceSturdy(block: Block, dx: number, dz: number): boolean {
  for (const box of BlockStates.byId(block.stateId).collisionBoxes) {
    if (dx !== 0) {
      const onFace = dx > 0 ? box.maxX >= 1 : box.minX <= 0
      if (onFace && box.minY <= 0 && box.maxY >= 1 && box.minZ <= 0 && box.maxZ >= 1) return true
    } else {
      const onFace = dz > 0 ? box.maxZ >= 1 : box.minZ <= 0
      if (onFace && box.minX <= 0 && box.maxX >= 1 && box.minY <= 0 && box.maxY >= 1) return true
    }
  }
  return false
}

function isOpenTrapdoorLadder(block: Block, below: Block | null): boolean {
  if (!baseName(block.name).endsWith("_trapdoor")) return false
  if (block.properties.open !== "true") return false
  if (!below || baseName(below.name) !== "ladder") return false

  return below.properties.facing === block.properties.facing
}

export const ENTITY_PUSH_STRENGTH = 0.05
const ENTITY_PUSH_MIN_DISTANCE = 0.01

function overlaps(a: Vec3, aWidth: number, aHeight: number, b: PushableEntity): boolean {
  return (
    Math.abs(a.x - b.position.x) < aWidth / 2 + b.width / 2 &&
    Math.abs(a.z - b.position.z) < aWidth / 2 + b.width / 2 &&
    a.y < b.position.y + b.height &&
    a.y + aHeight > b.position.y
  )
}

export interface PushableEntity {
  id: number
  position: Vec3

  width: number

  height: number

  velocity?: Vec3

  pushable?: boolean
}

export class Physics {
  position: Vec3 = { x: 0, y: 0, z: 0 }
  velocity: Vec3 = { x: 0, y: 0, z: 0 }
  yaw = 0
  pitch = 0
  onGround = false
  horizontalCollision = false
  // explicit gravity override; when unset, modifiers.gravity (from
  // effects / movement modifiers) wins
  gravity: number | undefined = undefined
  jumpVelocity = 0.42

  private gravityNow(): number {
    return this.gravity ?? this.modifiers.gravity
  }

  modifiers: MovementModifiers = { ...DEFAULT_MOVEMENT_MODIFIERS }

  inWater = false
  inLava = false

  waterHeight = 0
  lavaHeight = 0

  onClimbable = false

  fallFlying = false

  // spectator mode: movement ignores block collision entirely
  noclip = false

  // creative-style flight: no gravity, jump/sneak for vertical movement
  flying = false

  // ticks of air remaining (300 = full); drains while the head is submerged
  airSupply = 300

  stepHeight = 0.6

  fallDistance = 0

  fallDamage = 0

  fastLava: boolean
  waterPushFactor: number

  lavaPushFactor?: number

  private fluidPush: Vec3 = { x: 0, y: 0, z: 0 }
  private feetBlockName = ""
  private bubbleDrag = false

  constructor(
    readonly world: World,
    options: PhysicsOptions = {},
  ) {
    this.fastLava = options.fastLava ?? false
    this.waterPushFactor = options.waterPushFactor ?? DEFAULT_WATER_PUSH
    this.lavaPushFactor = options.lavaPushFactor
  }

  teleport(position: Vec3): void {
    this.position = { ...position }
    this.velocity = { x: 0, y: 0, z: 0 }
    this.fallDistance = 0
    this.fallDamage = 0
    this.refreshFluids()
  }

  tick(controls: Controls): void {
    this.fallDamage = 0
    this.refreshFluids()
    // head submerged (water surface above eye height) drains air
    if (this.inWater && this.waterHeight > 1.62) this.airSupply = Math.max(0, this.airSupply - 1)
    else if (this.inLava && this.lavaHeight > 1.62) this.airSupply = Math.max(0, this.airSupply - 1)
    else this.airSupply = 300
    this.refreshBlockState()
    this.applyFluidPush()

    if (this.fallFlying && (this.onClimbable || this.inWater || this.inLava)) this.fallFlying = false
    if (this.onGround) this.fallFlying = false

    if (this.fallFlying) {
      this.travelElytra()
    } else if (this.flying) {
      this.travelFly(controls)
    } else if (this.inWater || this.inLava) {
      this.travelFluid(controls)
    } else {
      this.travelAir(controls)
    }

    if (this.feetBlockName === "bubble_column") this.applyBubbleColumn()

    if (this.onClimbable || this.fallFlying) this.fallDistance = 0
    if (this.inWater || this.inLava || this.modifiers.slowFalling || this.modifiers.levitation > 0) {
      this.fallDistance = 0
    }
    if (this.onGround) {
      if (this.fallDistance > 3) this.fallDamage = Math.floor(this.fallDistance - 3)
      this.fallDistance = 0
    }
  }

  startFallFlying(): boolean {
    if (this.fallFlying || this.onGround || this.inWater || this.inLava || this.onClimbable) return false
    this.fallFlying = true
    this.fallDistance = 0
    return true
  }

  stopFallFlying(): void {
    this.fallFlying = false
  }

  applyFireworkBoost(): void {
    const look = this.viewVector()
    const v = this.velocity
    this.velocity = {
      x: v.x + look.x * 0.1 + (look.x * 1.5 - v.x) * 0.5,
      y: v.y + look.y * 0.1 + (look.y * 1.5 - v.y) * 0.5,
      z: v.z + look.z * 0.1 + (look.z * 1.5 - v.z) * 0.5,
    }
  }

  applyEntityPushing(
    position: Vec3,
    velocity: Vec3,
    entities: readonly PushableEntity[],
    selfId: number,
    selfWidth = HALF_WIDTH * 2,
    selfHeight = HEIGHT,
  ): Vec3 {
    const result = { ...velocity }

    for (const other of entities) {
      if (other.id === selfId || other.pushable === false) continue
      if (!overlaps(position, selfWidth, selfHeight, other)) continue

      let dx = other.position.x - position.x
      let dz = other.position.z - position.z
      let distance = Math.max(Math.abs(dx), Math.abs(dz))

      if (distance < ENTITY_PUSH_MIN_DISTANCE) {
        dx = selfId < other.id ? -1 : 1
        dz = 0
        distance = 1
      } else {
        distance = Math.sqrt(distance)
        dx /= distance
        dz /= distance
      }

      const scale = Math.min(1, 1 / distance) * ENTITY_PUSH_STRENGTH
      const ix = dx * scale
      const iz = dz * scale
      result.x -= ix
      result.z -= iz
      if (other.velocity) {
        other.velocity.x += ix
        other.velocity.z += iz
      }
    }

    return result
  }

  applyKnockback(vx: number, vy: number, vz: number): void {
    this.velocity.x += vx
    this.velocity.y += vy
    this.velocity.z += vz
    if (vy > 0) this.onGround = false
  }

  private travelAir(controls: Controls): void {
    if (this.onClimbable) {
      this.travelClimb(controls)
      return
    }

    const speed = (controls.sneak ? 0.065 : controls.sprint ? 0.28 : 0.21) * this.modifiers.speedMultiplier
    const target = this.inputVelocity(controls, speed)
    const control = this.onGround ? 0.55 : 0.15
    this.velocity.x += (target.x - this.velocity.x) * control
    this.velocity.z += (target.z - this.velocity.z) * control
    if (target.x === 0 && target.z === 0) {
      const drag = this.onGround ? 0.55 : 0.91
      this.velocity.x *= drag
      this.velocity.z *= drag
    }

    if (controls.jump && this.onGround) this.jump(controls)
    if (this.modifiers.levitation > 0) this.applyLevitation()
    else this.velocity.y = Math.max(this.velocity.y - this.gravityNow(), -3.92)
    if (this.velocity.y < 0) this.fallDistance -= this.velocity.y

    this.moveAll()
  }

  private travelClimb(controls: Controls): void {
    const speed = (controls.sneak ? 0.065 : controls.sprint ? 0.28 : 0.21) * this.modifiers.speedMultiplier
    const target = this.inputVelocity(controls, speed)
    const control = this.onGround ? 0.55 : 0.15
    this.velocity.x += (target.x - this.velocity.x) * control
    this.velocity.z += (target.z - this.velocity.z) * control
    this.velocity.x = Math.max(-CLIMBING_SPEED, Math.min(CLIMBING_SPEED, this.velocity.x))
    this.velocity.z = Math.max(-CLIMBING_SPEED, Math.min(CLIMBING_SPEED, this.velocity.z))

    if (controls.jump) {
      this.velocity.y = CLIMB_UP_SPEED
    } else {
      this.velocity.y = Math.max(this.velocity.y - this.gravityNow(), -CLIMBING_SPEED)
      if (controls.sneak && this.velocity.y < 0 && this.feetBlockName !== "scaffolding") {
        this.velocity.y = 0
      }
    }

    this.fallDistance = 0
    this.moveAll()

    if (this.horizontalCollision) this.velocity.y = Math.max(this.velocity.y, CLIMB_UP_SPEED)
  }

  private travelElytra(): void {
    const look = this.viewVector()
    const lean = (this.pitch * Math.PI) / 180
    const lookHorizontal = Math.hypot(look.x, look.z)
    const moveHorizontal = Math.hypot(this.velocity.x, this.velocity.z)
    const lift = Math.cos(lean) ** 2
    const movement = { ...this.velocity }

    movement.y += this.gravityNow() * (-1 + lift * 0.75)
    if (movement.y < 0 && lookHorizontal > 0) {
      const convert = movement.y * -0.1 * lift
      movement.x += (look.x * convert) / lookHorizontal
      movement.y += convert
      movement.z += (look.z * convert) / lookHorizontal
    }

    if (lean < 0 && lookHorizontal > 0) {
      const convert = moveHorizontal * -Math.sin(lean) * 0.04
      movement.x += (-look.x * convert) / lookHorizontal
      movement.y += convert * 3.2
      movement.z += (-look.z * convert) / lookHorizontal
    }

    if (lookHorizontal > 0) {
      movement.x += ((look.x / lookHorizontal) * moveHorizontal - movement.x) * 0.1
      movement.z += ((look.z / lookHorizontal) * moveHorizontal - movement.z) * 0.1
    }

    this.velocity = { x: movement.x * 0.99, y: movement.y * 0.98, z: movement.z * 0.99 }
    this.fallDistance = 0
    this.moveAll()
  }

  private travelFluid(controls: Controls): void {
    const water = this.inWater
    const fluidHeight = water ? this.waterHeight : this.lavaHeight
    const jump = controls.jump

    if (jump) {
      if (this.onGround && fluidHeight <= 0.4) this.jump(controls)
      else this.velocity.y += 0.04
    }

    const movingDown = this.velocity.y <= 0
    const direction = this.inputDirection(controls)

    if (water) {
      let drag = controls.sprint ? 0.9 : 0.8
      let speed = 0.02
      let efficiency = this.modifiers.waterEfficiency
      if (!this.onGround) efficiency *= 0.5
      if (efficiency > 0) {
        drag += (0.54600006 - drag) * efficiency
        speed += (0.1 - speed) * efficiency
      }
      if (this.modifiers.dolphinsGrace) drag = 0.96

      this.velocity.x += direction.x * speed
      this.velocity.z += direction.z * speed
      this.moveAll()

      if (this.horizontalCollision && this.onClimbable) this.velocity.y = 0.2

      this.velocity.x *= drag
      this.velocity.y *= 0.8
      this.velocity.z *= drag
      this.applyFluidGravity(movingDown)
    } else {
      this.velocity.x += direction.x * 0.02
      this.velocity.z += direction.z * 0.02
      this.moveAll()

      if (this.lavaHeight <= 0.4) {
        this.velocity.x *= 0.5
        this.velocity.y *= 0.8
        this.velocity.z *= 0.5
        this.applyFluidGravity(movingDown)
      } else {
        this.velocity.x *= 0.5
        this.velocity.y *= 0.5
        this.velocity.z *= 0.5
      }
      this.velocity.y -= this.gravityNow() / 4
    }
  }

  private jump(controls: Controls): void {
    const power = this.jumpVelocity + this.modifiers.jumpBoost
    this.velocity.y = Math.max(power, this.velocity.y)
    if (controls.sprint) {
      const yaw = (this.yaw * Math.PI) / 180
      this.velocity.x += -Math.sin(yaw) * 0.2
      this.velocity.z += Math.cos(yaw) * 0.2
    }
    this.onGround = false
  }

  private applyLevitation(): void {
    if (this.modifiers.levitation === 0) return
    this.velocity.y += (0.05 * this.modifiers.levitation - this.velocity.y) * 0.2
  }

  private applyFluidGravity(movingDown: boolean): void {
    const gravity = this.gravityNow()
    if (gravity === 0) return
    const y = this.velocity.y
    if (movingDown && Math.abs(y - 0.005) >= 0.003 && Math.abs(y - gravity / 16) < 0.003) {
      this.velocity.y = -0.003
    } else {
      this.velocity.y = y - gravity / 16
    }
  }

  private moveAll(): void {
    this.horizontalCollision = false
    const start = { ...this.position }
    const grounded = this.onGround
    const moveX = this.velocity.x
    const moveZ = this.velocity.z

    this.moveAxis("y", this.velocity.y)
    this.moveAxis("x", moveX)
    this.moveAxis("z", moveZ)

    if (this.horizontalCollision && this.stepHeight > 0 && grounded && !this.fallFlying) {
      this.tryStepUp(start, moveX, moveZ)
    }
  }

  private tryStepUp(start: Vec3, moveX: number, moveZ: number): void {
    const blocked = {
      position: { ...this.position },
      velocity: { ...this.velocity },
      onGround: this.onGround,
    }
    const blockedDistance = (blocked.position.x - start.x) ** 2 + (blocked.position.z - start.z) ** 2

    this.position = { ...start }
    this.velocity = { ...blocked.velocity }
    this.moveAxis("y", this.stepHeight)
    this.moveAxis("x", moveX)
    this.moveAxis("z", moveZ)

    const steppedDistance = (this.position.x - start.x) ** 2 + (this.position.z - start.z) ** 2
    if (steppedDistance <= blockedDistance + 1e-8) {
      this.position = blocked.position
      this.velocity = blocked.velocity
      this.onGround = blocked.onGround
      return
    }

    this.moveAxis("y", -this.stepHeight)
  }

  private inputDirection(controls: Controls): { x: number; z: number } {
    let forward = (controls.forward ? 1 : 0) - (controls.backward ? 1 : 0)
    let strafe = (controls.right ? 1 : 0) - (controls.left ? 1 : 0)
    const length = Math.hypot(forward, strafe)
    if (length > 0) {
      forward /= length
      strafe /= length
    }
    const yaw = (this.yaw * Math.PI) / 180
    return {
      x: -Math.sin(yaw) * forward + Math.cos(yaw) * strafe,
      z: Math.cos(yaw) * forward + Math.sin(yaw) * strafe,
    }
  }

  private inputVelocity(controls: Controls, speed: number): { x: number; z: number } {
    const direction = this.inputDirection(controls)
    return { x: direction.x * speed, z: direction.z * speed }
  }

  private refreshFluids(): void {
    this.inWater = false
    this.inLava = false
    this.waterHeight = 0
    this.lavaHeight = 0

    const x0 = Math.floor(this.position.x - HALF_WIDTH)
    const x1 = Math.floor(this.position.x + HALF_WIDTH)
    const y0 = Math.floor(this.position.y)
    const y1 = Math.floor(this.position.y + HEIGHT)
    const z0 = Math.floor(this.position.z - HALF_WIDTH)
    const z1 = Math.floor(this.position.z + HALF_WIDTH)

    const push = { x: 0, y: 0, z: 0 }
    let waterCells = 0
    let lavaCells = 0

    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          const fluid = fluidAtBlock(this.world, x, y, z)
          if (fluid.kind === "empty") continue
          const top = y + fluid.height
          if (top < this.position.y) continue
          const depth = top - this.position.y

          const flow = this.fluidFlow(x, y, z, fluid.kind)
          const scale = Math.min(depth, 0.4)
          push.x += flow.x * scale
          push.y += flow.y * scale
          push.z += flow.z * scale

          if (fluid.kind === "water") {
            this.inWater = true
            this.waterHeight = Math.max(this.waterHeight, depth)
            waterCells++
          } else {
            this.inLava = true
            this.lavaHeight = Math.max(this.lavaHeight, depth)
            lavaCells++
          }
        }
      }
    }

    const cells = waterCells || lavaCells
    if (cells > 0) {
      push.x /= cells
      push.y /= cells
      push.z /= cells
      const factor =
        waterCells > 0
          ? this.waterPushFactor
          : (this.lavaPushFactor ?? (this.fastLava ? FAST_LAVA_PUSH : DEFAULT_LAVA_PUSH))
      this.fluidPush = { x: push.x * factor, y: push.y * factor, z: push.z * factor }
    } else {
      this.fluidPush = { x: 0, y: 0, z: 0 }
    }
  }

  private fluidFlow(blockX: number, blockY: number, blockZ: number, kind: "water" | "lava"): Vec3 {
    const current = fluidAtBlock(this.world, blockX, blockY, blockZ)
    let x = 0
    let z = 0

    for (const [dx, dz] of HORIZONTAL) {
      const nx = blockX + dx
      const nz = blockZ + dz
      const neighbor = fluidAtBlock(this.world, nx, blockY, nz)

      if (neighbor.kind !== "empty" && neighbor.kind !== kind) continue

      let height = neighbor.height
      let difference = 0
      if (height === 0) {
        if (!blocksMotion(this.world.getBlock(nx, blockY, nz))) {
          const below = fluidAtBlock(this.world, nx, blockY - 1, nz)
          if (below.kind === "empty" || below.kind === kind) {
            height = below.height
            if (height > 0) difference = current.height - (height - 8 / 9)
          }
        }
      } else {
        difference = current.height - height
      }

      if (difference !== 0) {
        x += dx * difference
        z += dz * difference
      }
    }

    let flow: Vec3 = { x, y: 0, z }
    if (current.falling) {
      for (const [dx, dz] of HORIZONTAL) {
        if (
          this.isSolidFace(blockX + dx, blockY, blockZ + dz, dx, dz, kind) ||
          this.isSolidFace(blockX + dx, blockY + 1, blockZ + dz, dx, dz, kind)
        ) {
          const horizontal = Math.hypot(x, z)
          flow = { x: horizontal > 0 ? x / horizontal : 0, y: -6, z: horizontal > 0 ? z / horizontal : 0 }
          break
        }
      }
    }

    const length = Math.hypot(flow.x, flow.y, flow.z)
    if (length === 0) return { x: 0, y: 0, z: 0 }
    return { x: flow.x / length, y: flow.y / length, z: flow.z / length }
  }

  private isSolidFace(
    blockX: number,
    blockY: number,
    blockZ: number,
    dx: number,
    dz: number,
    kind: "water" | "lava",
  ): boolean {
    const neighbor = fluidAtBlock(this.world, blockX, blockY, blockZ)
    if (neighbor.kind === kind) return false
    const block = this.world.getBlock(blockX, blockY, blockZ)
    if (!block) return false
    const name = baseName(block.name)
    if (name === "ice" || name === "frosted_ice") return false
    return isFaceSturdy(block, dx, dz)
  }

  private applyFluidPush(): void {
    const push = this.fluidPush
    const length = Math.hypot(push.x, push.y, push.z)
    if (length === 0) return

    const minPush = 0.003
    const scaled = Math.abs(this.velocity.x) < minPush && Math.abs(this.velocity.z) < minPush && length < minPush * 1.5
    const factor = scaled ? (minPush * 1.5) / length : 1
    this.velocity.x += push.x * factor
    this.velocity.y += push.y * factor
    this.velocity.z += push.z * factor
  }

  private refreshBlockState(): void {
    const block = this.world.getBlock(
      Math.floor(this.position.x),
      Math.floor(this.position.y),
      Math.floor(this.position.z),
    )
    if (!block) {
      this.feetBlockName = ""
      this.onClimbable = false
      this.bubbleDrag = false
      return
    }
    this.feetBlockName = baseName(block.name)
    const below = this.world.getBlock(
      Math.floor(this.position.x),
      Math.floor(this.position.y) - 1,
      Math.floor(this.position.z),
    )
    this.onClimbable = CLIMBABLE_BLOCKS.has(this.feetBlockName) || isOpenTrapdoorLadder(block, below)
    this.bubbleDrag = block.properties.drag === "true"
  }

  private applyBubbleColumn(): void {
    const above = this.world.getBlock(
      Math.floor(this.position.x),
      Math.floor(this.position.y) + 1,
      Math.floor(this.position.z),
    )
    const aboveEmpty = above !== null && AIR_BLOCKS.has(baseName(above.name))

    if (aboveEmpty) {
      this.velocity.y = this.bubbleDrag ? Math.max(-0.9, this.velocity.y - 0.03) : Math.min(1.8, this.velocity.y + 0.1)
    } else {
      this.velocity.y = this.bubbleDrag ? Math.max(-0.3, this.velocity.y - 0.03) : Math.min(0.7, this.velocity.y + 0.06)
      this.fallDistance = 0
    }
  }

  private viewVector(): Vec3 {
    const yaw = (this.yaw * Math.PI) / 180
    const pitch = (this.pitch * Math.PI) / 180
    const cosPitch = Math.cos(pitch)
    return {
      x: -Math.sin(yaw) * cosPitch,
      y: -Math.sin(pitch),
      z: Math.cos(yaw) * cosPitch,
    }
  }

  private travelFly(controls: Controls): void {
    const speed = 0.2 * (controls.sprint ? 2 : 1)
    const forward = (controls.forward ? 1 : 0) - (controls.backward ? 1 : 0)
    const right = (controls.right ? 1 : 0) - (controls.left ? 1 : 0)
    const yaw = (this.yaw * Math.PI) / 180
    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)
    // same yaw convention as travelAir: forward = (-sin, cos), right = (cos, sin)
    const vx = (-sin * forward + cos * right) * speed
    const vz = (cos * forward + sin * right) * speed
    const vy = ((controls.jump ? 1 : 0) - (controls.sneak ? 1 : 0)) * speed
    this.velocity = { x: vx, y: vy, z: vz }
    this.moveAxis("y", vy)
    this.moveAxis("x", vx)
    this.moveAxis("z", vz)
    this.fallDistance = 0
  }

  private moveAxis(axis: "x" | "y" | "z", amount: number): void {
    if (amount === 0) return
    if (this.noclip) {
      this.position[axis] += amount
      if (axis === "y") this.onGround = false
      return
    }
    const next = { ...this.position }
    next[axis] += amount

    const x0 = this.position.x - HALF_WIDTH
    const x1 = this.position.x + HALF_WIDTH
    const y0 = this.position.y
    const y1 = this.position.y + HEIGHT
    const z0 = this.position.z - HALF_WIDTH
    const z1 = this.position.z + HALF_WIDTH

    const minX = axis === "x" ? Math.min(this.position.x, next.x) - HALF_WIDTH : x0
    const maxX = axis === "x" ? Math.max(this.position.x, next.x) + HALF_WIDTH : x1
    const minY = axis === "y" ? Math.min(this.position.y, next.y) : y0
    const maxY = axis === "y" ? Math.max(this.position.y, next.y) + HEIGHT : y1
    const minZ = axis === "z" ? Math.min(this.position.z, next.z) - HALF_WIDTH : z0
    const maxZ = axis === "z" ? Math.max(this.position.z, next.z) + HALF_WIDTH : z1

    const size = axis === "y" ? HEIGHT : HALF_WIDTH
    let hit = false

    for (let y = Math.floor(minY) - 1; y <= Math.floor(maxY) + 1; y++) {
      for (let z = Math.floor(minZ) - 1; z <= Math.floor(maxZ) + 1; z++) {
        for (let x = Math.floor(minX) - 1; x <= Math.floor(maxX) + 1; x++) {
          const block = this.world.getBlock(x, y, z)
          if (!block) continue
          for (const box of BlockStates.byId(block.stateId).collisionBoxes) {
            const bx0 = x + box.minX
            const bx1 = x + box.maxX
            const by0 = y + box.minY
            const by1 = y + box.maxY
            const bz0 = z + box.minZ
            const bz1 = z + box.maxZ

            if (axis === "x") {
              if (by1 <= y0 + EPSILON || by0 >= y1 - EPSILON) continue
              if (bz1 <= z0 + EPSILON || bz0 >= z1 - EPSILON) continue
            } else if (axis === "y") {
              if (bx1 <= x0 + EPSILON || bx0 >= x1 - EPSILON) continue
              if (bz1 <= z0 + EPSILON || bz0 >= z1 - EPSILON) continue
            } else {
              if (bx1 <= x0 + EPSILON || bx0 >= x1 - EPSILON) continue
              if (by1 <= y0 + EPSILON || by0 >= y1 - EPSILON) continue
            }

            if (amount > 0) {
              const face = axis === "x" ? bx0 : axis === "y" ? by0 : bz0
              const behind =
                axis === "x" ? bx1 <= x0 + EPSILON : axis === "y" ? by1 <= y0 + EPSILON : bz1 <= z0 + EPSILON
              if (behind) continue
              const clamped = Math.min(next[axis], face - size)
              if (clamped === next[axis]) continue
              next[axis] = clamped
            } else {
              const face = axis === "x" ? bx1 : axis === "y" ? by1 : bz1
              const behind =
                axis === "x" ? bx0 >= x1 - EPSILON : axis === "y" ? by0 >= y1 - EPSILON : bz0 >= z1 - EPSILON
              if (behind) continue
              const clamped = Math.max(next[axis], face + (axis === "y" ? 0 : HALF_WIDTH + EPSILON))
              if (clamped === next[axis]) continue
              next[axis] = clamped
            }
            hit = true
          }
        }
      }
    }

    if (!hit) {
      this.position = next
      if (axis === "y") this.onGround = false
      return
    }

    this.position[axis] = next[axis]
    if (axis === "y") {
      this.velocity.y = 0
      if (amount < 0) this.onGround = true
    } else {
      this.velocity[axis] = 0
      this.horizontalCollision = true
    }
  }
}

export * from "./ride"
