import { BlockStates, type Vec3 } from "@dripleaf/protocol"
import { fluidAt, fluidSurfaceHeight, isFluidSource } from "./fluids"
import type { World } from "./world"

export interface VehicleControls {
  forward: boolean
  backward: boolean
  left: boolean
  right: boolean
}

export const defaultVehicleControls = (): VehicleControls => ({
  forward: false,
  backward: false,
  left: false,
  right: false,
})

export interface Vehicle {
  position: Vec3
  velocity: Vec3
  yaw: number

  inWater?: boolean
  onGround?: boolean

  width?: number

  height?: number

  stepHeight?: number
}

export interface VehicleEntity {
  id: number
  position: Vec3
  width: number
  height: number
  velocity?: Vec3
  pushable?: boolean
}

export interface VehicleMovementOptions {
  acceleration?: number

  drag?: number

  maxSpeed?: number

  turnSpeed?: number

  gravity?: number

  world?: World
  width?: number
  height?: number
  stepHeight?: number

  entities?: readonly VehicleEntity[]

  ignoreEntityIds?: readonly number[]
}

export function applyVehicleMovement(
  vehicle: Vehicle,
  controls: VehicleControls,
  options: VehicleMovementOptions = {},
): void {
  const accel = options.acceleration ?? 0.04
  const drag = options.drag ?? (vehicle.inWater ? 0.9 : 0.91)
  const maxSpeed = options.maxSpeed ?? 0.4
  const gravity = vehicle.inWater ? 0 : (options.gravity ?? 0.08)
  const turnSpeed = options.turnSpeed ?? 0

  vehicle.yaw += ((controls.left ? 1 : 0) - (controls.right ? 1 : 0)) * turnSpeed

  const direction = vehicleInputDirection(vehicle, controls)
  vehicle.velocity.x += direction.x * accel
  vehicle.velocity.z += direction.z * accel

  vehicle.velocity.x *= drag
  vehicle.velocity.z *= drag

  const speed = Math.hypot(vehicle.velocity.x, vehicle.velocity.z)
  if (speed > maxSpeed) {
    const scale = maxSpeed / speed
    vehicle.velocity.x *= scale
    vehicle.velocity.z *= scale
  }

  vehicle.velocity.y = vehicle.inWater ? vehicle.velocity.y * 0.8 : vehicle.velocity.y - gravity

  if (!options.world && vehicle.onGround && vehicle.velocity.y < 0) vehicle.velocity.y = 0

  if (!options.world) {
    vehicle.position = {
      x: vehicle.position.x + vehicle.velocity.x,
      y: vehicle.position.y + vehicle.velocity.y,
      z: vehicle.position.z + vehicle.velocity.z,
    }
    if (options.entities) blockVehicleAgainstEntities(vehicle, options.entities, options.ignoreEntityIds)
    return
  }

  moveVehicleColliding(
    vehicle,
    options.world,
    options.width ?? vehicle.width ?? VEHICLE_WIDTH,
    options.height ?? vehicle.height ?? VEHICLE_HEIGHT,
    options.stepHeight ?? vehicle.stepHeight ?? 0,
  )
  if (options.entities) blockVehicleAgainstEntities(vehicle, options.entities, options.ignoreEntityIds)
}

const VEHICLE_WIDTH = 0.98
const VEHICLE_HEIGHT = 0.7
const EPSILON = 1e-4

function moveVehicleColliding(vehicle: Vehicle, world: World, width: number, height: number, stepHeight: number): void {
  const start = { ...vehicle.position }
  const grounded = vehicle.onGround ?? false
  const moveX = vehicle.velocity.x
  const moveZ = vehicle.velocity.z

  moveVehicleAxis(vehicle, world, "y", vehicle.velocity.y, width, height)
  const hitX = moveVehicleAxis(vehicle, world, "x", moveX, width, height)
  const hitZ = moveVehicleAxis(vehicle, world, "z", moveZ, width, height)

  if ((hitX || hitZ) && grounded && stepHeight > 0) {
    const blockedPosition = { ...vehicle.position }
    const blockedVelocity = { ...vehicle.velocity }
    const blockedGround = vehicle.onGround
    const blockedDistance = (blockedPosition.x - start.x) ** 2 + (blockedPosition.z - start.z) ** 2

    vehicle.position = { ...start }
    vehicle.velocity = { ...blockedVelocity }
    moveVehicleAxis(vehicle, world, "y", stepHeight, width, height)
    moveVehicleAxis(vehicle, world, "x", moveX, width, height)
    moveVehicleAxis(vehicle, world, "z", moveZ, width, height)

    const steppedDistance = (vehicle.position.x - start.x) ** 2 + (vehicle.position.z - start.z) ** 2
    if (steppedDistance <= blockedDistance + 1e-8) {
      vehicle.position = blockedPosition
      vehicle.velocity = blockedVelocity
      vehicle.onGround = blockedGround
    } else {
      moveVehicleAxis(vehicle, world, "y", -stepHeight, width, height)
    }
  }
}

function moveVehicleAxis(
  vehicle: Vehicle,
  world: World,
  axis: "x" | "y" | "z",
  amount: number,
  width: number,
  height: number,
): boolean {
  if (amount === 0) return false

  const half = width / 2
  const position = vehicle.position
  const next = { ...position }
  next[axis] += amount

  const x0 = position.x - half
  const x1 = position.x + half
  const y0 = position.y
  const y1 = position.y + height
  const z0 = position.z - half
  const z1 = position.z + half

  const minX = axis === "x" ? Math.min(position.x, next.x) - half : x0
  const maxX = axis === "x" ? Math.max(position.x, next.x) + half : x1
  const minY = axis === "y" ? Math.min(position.y, next.y) : y0
  const maxY = axis === "y" ? Math.max(position.y, next.y) + height : y1
  const minZ = axis === "z" ? Math.min(position.z, next.z) - half : z0
  const maxZ = axis === "z" ? Math.max(position.z, next.z) + half : z1

  const size = axis === "y" ? height : half
  let hit = false

  for (let y = Math.floor(minY) - 1; y <= Math.floor(maxY) + 1; y++) {
    for (let z = Math.floor(minZ) - 1; z <= Math.floor(maxZ) + 1; z++) {
      for (let x = Math.floor(minX) - 1; x <= Math.floor(maxX) + 1; x++) {
        const block = world.getBlock(x, y, z)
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
            const behind = axis === "x" ? bx1 <= x0 + EPSILON : axis === "y" ? by1 <= y0 + EPSILON : bz1 <= z0 + EPSILON
            if (behind) continue
            const clamped = Math.min(next[axis], face - size)
            if (clamped === next[axis]) continue
            next[axis] = clamped
          } else {
            const face = axis === "x" ? bx1 : axis === "y" ? by1 : bz1
            const behind = axis === "x" ? bx0 >= x1 - EPSILON : axis === "y" ? by0 >= y1 - EPSILON : bz0 >= z1 - EPSILON
            if (behind) continue
            const clamped = Math.max(next[axis], face + (axis === "y" ? 0 : half + EPSILON))
            if (clamped === next[axis]) continue
            next[axis] = clamped
          }
          hit = true
        }
      }
    }
  }

  if (!hit) {
    vehicle.position = next
    if (axis === "y") vehicle.onGround = false
    return false
  }

  vehicle.position[axis] = next[axis]
  if (axis === "y") {
    vehicle.velocity.y = 0
    vehicle.onGround = amount < 0
    return false
  }

  vehicle.velocity[axis] = 0
  return true
}

export function vehicleInputDirection(
  vehicle: Pick<Vehicle, "yaw">,
  controls: VehicleControls,
): { x: number; z: number } {
  let forward = (controls.forward ? 1 : 0) - (controls.backward ? 1 : 0)
  let strafe = (controls.right ? 1 : 0) - (controls.left ? 1 : 0)
  const length = Math.hypot(forward, strafe)
  if (length > 0) {
    forward /= length
    strafe /= length
  }
  const yaw = (vehicle.yaw * Math.PI) / 180
  return {
    x: -Math.sin(yaw) * forward + Math.cos(yaw) * strafe,
    z: Math.cos(yaw) * forward + Math.sin(yaw) * strafe,
  }
}

export function relativeToWorld(vehicle: Pick<Vehicle, "yaw">, relative: Vec3): Vec3 {
  const yaw = (vehicle.yaw * Math.PI) / 180
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return {
    x: relative.x * cos - relative.z * sin,
    y: relative.y,
    z: relative.x * sin + relative.z * cos,
  }
}

export function worldToRelative(vehicle: Pick<Vehicle, "yaw">, world: Vec3): Vec3 {
  const yaw = (vehicle.yaw * Math.PI) / 180
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return {
    x: world.x * cos + world.z * sin,
    y: world.y,
    z: -world.x * sin + world.z * cos,
  }
}

export function riderPosition(vehicle: Vehicle, offset?: Vec3): Vec3 {
  const local = relativeToWorld(vehicle, offset ?? { x: 0, y: rideHeight(vehicle), z: 0 })
  return {
    x: vehicle.position.x + local.x,
    y: vehicle.position.y + local.y,
    z: vehicle.position.z + local.z,
  }
}

export function rideHeight(vehicle: Pick<Vehicle, "height">): number {
  return (vehicle.height ?? VEHICLE_HEIGHT) / 3
}

export const BOAT_WIDTH = 1.375
export const BOAT_HEIGHT = 0.5625

export type BoatStatus = "in_air" | "in_water" | "under_water" | "under_flowing_water" | "on_land"

export interface Boat extends Vehicle {
  status?: BoatStatus
  waterLevel?: number
  landFriction?: number
  lastYd?: number
  deltaRotation?: number

  driven?: boolean

  hurtTime?: number

  damage?: number
}

export interface BoatOptions {
  width?: number
  height?: number

  gravity?: number

  entities?: readonly VehicleEntity[]
  ignoreEntityIds?: readonly number[]
}

export function tickBoat(boat: Boat, world: World, controls: VehicleControls, options: BoatOptions = {}): void {
  const width = options.width ?? boat.width ?? BOAT_WIDTH
  const height = options.height ?? boat.height ?? BOAT_HEIGHT
  const gravity = options.gravity ?? 0.04
  boat.width = width
  boat.height = height
  tickBoatTimers(boat)

  const oldStatus = boat.status ?? "in_air"
  const status = boatStatus(boat, world, width, height)
  boat.status = status

  let sinking = -gravity
  let buoyancy = 0
  let drag = 0.05

  if (oldStatus === "in_air" && status !== "in_air" && status !== "on_land") {
    const surface = waterLevelAbove(boat, world, width, height, boat.lastYd ?? 0)
    boat.position = { ...boat.position, y: surface - height + 0.101 }
    boat.velocity = { ...boat.velocity, y: 0 }
    boat.lastYd = 0
    boat.status = "in_water"
  } else {
    if (status === "in_water") {
      buoyancy = ((boat.waterLevel ?? boat.position.y) - boat.position.y) / height
      drag = 0.9
    } else if (status === "under_flowing_water") {
      sinking = -7e-4
      drag = 0.9
    } else if (status === "under_water") {
      buoyancy = 0.01
      drag = 0.45
    } else if (status === "in_air") {
      drag = 0.9
    } else if (status === "on_land") {
      drag = boat.landFriction ?? 0.6
      if (boat.driven) drag /= 2
    }

    const velocity = boat.velocity
    boat.velocity = {
      x: velocity.x * drag,
      y: velocity.y + sinking,
      z: velocity.z * drag,
    }
    boat.deltaRotation = (boat.deltaRotation ?? 0) * drag
    if (buoyancy > 0) {
      boat.velocity.y = (boat.velocity.y + buoyancy * (gravity / 0.65)) * 0.75
    }
  }

  if (status !== "in_air" && status !== "on_land") applyBoatBubbleColumn(boat, world)

  controlBoat(boat, controls)

  const moveY = boat.velocity.y
  moveVehicleColliding(boat, world, width, height, 0)
  if (options.entities) blockVehicleAgainstEntities(boat, options.entities, options.ignoreEntityIds)
  boat.lastYd = moveY
}

function controlBoat(boat: Boat, controls: VehicleControls): void {
  let rotation = boat.deltaRotation ?? 0
  let thrust = 0

  if (controls.left) rotation--
  if (controls.right) rotation++

  if (controls.left !== controls.right && !controls.forward && !controls.backward) thrust += 0.005

  boat.yaw += rotation
  if (controls.forward) thrust += 0.04
  if (controls.backward) thrust -= 0.005

  const yaw = (boat.yaw * Math.PI) / 180
  boat.velocity.x += Math.sin(-yaw) * thrust
  boat.velocity.z += Math.cos(yaw) * thrust
  boat.deltaRotation = rotation
}

function boatStatus(boat: Boat, world: World, width: number, height: number): BoatStatus {
  const underwater = underwaterStatus(boat, world, width, height)
  if (underwater) {
    boat.waterLevel = boat.position.y + height
    return underwater
  }
  if (checkInWater(boat, world, width)) return "in_water"

  const friction = groundFriction(boat, world, width)
  if (friction > 0) {
    boat.landFriction = friction
    return "on_land"
  }
  return "in_air"
}

function underwaterStatus(boat: Boat, world: World, width: number, height: number): BoatStatus | null {
  const minX = Math.floor(boat.position.x - width / 2)
  const maxX = Math.ceil(boat.position.x + width / 2)
  const minZ = Math.floor(boat.position.z - width / 2)
  const maxZ = Math.ceil(boat.position.z + width / 2)
  const top = boat.position.y + height + 0.001
  let found = false

  for (let y = Math.floor(boat.position.y + height); y < Math.ceil(top); y++) {
    for (let z = minZ; z < maxZ; z++) {
      for (let x = minX; x < maxX; x++) {
        const fluid = fluidAt(world, x, y, z)
        if (fluid.kind !== "water" || top >= y + fluidSurfaceHeight(world, x, y, z)) continue
        if (!isFluidSource(fluid)) return "under_flowing_water"
        found = true
      }
    }
  }
  return found ? "under_water" : null
}

function checkInWater(boat: Boat, world: World, width: number): boolean {
  const minX = Math.floor(boat.position.x - width / 2)
  const maxX = Math.ceil(boat.position.x + width / 2)
  const minY = Math.floor(boat.position.y)
  const maxY = Math.ceil(boat.position.y + 0.001)
  const minZ = Math.floor(boat.position.z - width / 2)
  const maxZ = Math.ceil(boat.position.z + width / 2)
  let level = -Infinity
  let touching = false

  for (let y = minY; y < maxY; y++) {
    for (let z = minZ; z < maxZ; z++) {
      for (let x = minX; x < maxX; x++) {
        if (fluidAt(world, x, y, z).kind !== "water") continue
        const surface = y + fluidSurfaceHeight(world, x, y, z)
        level = Math.max(level, surface)
        touching ||= boat.position.y < surface
      }
    }
  }
  boat.waterLevel = level
  return touching
}

function waterLevelAbove(boat: Boat, world: World, width: number, height: number, lastYd: number): number {
  const minX = Math.floor(boat.position.x - width / 2)
  const maxX = Math.ceil(boat.position.x + width / 2)
  const minZ = Math.floor(boat.position.z - width / 2)
  const maxZ = Math.ceil(boat.position.z + width / 2)
  const start = Math.floor(boat.position.y + height)
  const end = Math.ceil(boat.position.y + height - lastYd)

  for (let y = start; y < end; y++) {
    let level = 0
    for (let z = minZ; z < maxZ; z++) {
      for (let x = minX; x < maxX; x++) {
        level = Math.max(level, fluidSurfaceHeight(world, x, y, z))
      }
    }
    if (level < 1) return y + level
  }
  return end + 1
}

const DEFAULT_FRICTION = 0.6
const ICE_FRICTION = 0.98
const SLIME_FRICTION = 0.8

function groundFriction(boat: Boat, world: World, width: number): number {
  const y = Math.floor(boat.position.y - 0.001)
  const minX = Math.floor(boat.position.x - width / 2) - 1
  const maxX = Math.ceil(boat.position.x + width / 2) + 1
  const minZ = Math.floor(boat.position.z - width / 2) - 1
  const maxZ = Math.ceil(boat.position.z + width / 2) + 1
  let total = 0
  let count = 0

  for (let z = minZ; z < maxZ; z++) {
    for (let x = minX; x < maxX; x++) {
      const block = world.getBlock(x, y, z)
      if (!block || !block.solid) continue
      const name = block.name.startsWith("minecraft:") ? block.name.slice(10) : block.name
      if (name === "lily_pad") continue
      total +=
        name === "ice" || name === "frosted_ice" || name === "blue_ice"
          ? ICE_FRICTION
          : name === "slime_block"
            ? SLIME_FRICTION
            : DEFAULT_FRICTION
      count++
    }
  }
  return count > 0 ? total / count : 0
}

const ENTITY_PUSH_STRENGTH = 0.05
const ENTITY_PUSH_MIN_DISTANCE = 0.01

export function pushEntitiesWithVehicle(
  vehicle: Vehicle,
  entities: readonly VehicleEntity[],
  ignoreIds: readonly number[] = [],
): Vec3 {
  const width = vehicle.width ?? VEHICLE_WIDTH
  const height = vehicle.height ?? VEHICLE_HEIGHT
  const result = { ...vehicle.velocity }

  for (const other of entities) {
    if (other.pushable === false || ignoreIds.includes(other.id)) continue
    if (
      Math.abs(vehicle.position.x - other.position.x) >= width / 2 + other.width / 2 ||
      Math.abs(vehicle.position.z - other.position.z) >= width / 2 + other.width / 2 ||
      vehicle.position.y >= other.position.y + other.height ||
      vehicle.position.y + height <= other.position.y
    ) {
      continue
    }

    let dx = other.position.x - vehicle.position.x
    let dz = other.position.z - vehicle.position.z
    let distance = Math.max(Math.abs(dx), Math.abs(dz))

    if (distance < ENTITY_PUSH_MIN_DISTANCE) {
      dx = vehicle.position.x < other.position.x ? -1 : 1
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

  vehicle.velocity.x = result.x
  vehicle.velocity.z = result.z
  return result
}

const MIN_PENETRATION = 1e-6

export function blockVehicleAgainstEntities(
  vehicle: Vehicle,
  entities: readonly VehicleEntity[],
  ignoreIds: readonly number[] = [],
): boolean {
  const width = vehicle.width ?? VEHICLE_WIDTH
  const height = vehicle.height ?? VEHICLE_HEIGHT
  let blocked = false

  for (const other of entities) {
    if (ignoreIds.includes(other.id)) continue

    const vx0 = vehicle.position.x - width / 2
    const vx1 = vehicle.position.x + width / 2
    const vy0 = vehicle.position.y
    const vy1 = vehicle.position.y + height
    const vz0 = vehicle.position.z - width / 2
    const vz1 = vehicle.position.z + width / 2
    const ox0 = other.position.x - other.width / 2
    const ox1 = other.position.x + other.width / 2
    const oy0 = other.position.y
    const oy1 = other.position.y + other.height
    const oz0 = other.position.z - other.width / 2
    const oz1 = other.position.z + other.width / 2

    const overlapX = Math.min(vx1, ox1) - Math.max(vx0, ox0)
    const overlapY = Math.min(vy1, oy1) - Math.max(vy0, oy0)
    const overlapZ = Math.min(vz1, oz1) - Math.max(vz0, oz0)
    if (overlapX <= MIN_PENETRATION || overlapY <= MIN_PENETRATION || overlapZ <= MIN_PENETRATION) continue

    if (overlapX < overlapZ) {
      const away = vehicle.position.x < other.position.x ? -1 : 1
      vehicle.position.x += away * overlapX
      if (vehicle.velocity.x * away < 0) vehicle.velocity.x = 0
    } else {
      const away = vehicle.position.z < other.position.z ? -1 : 1
      vehicle.position.z += away * overlapZ
      if (vehicle.velocity.z * away < 0) vehicle.velocity.z = 0
    }
    blocked = true
  }

  return blocked
}

export const MINECART_WIDTH = 0.98
export const MINECART_HEIGHT = 0.7

const MINECART_GRAVITY = 0.04
const MINECART_RAIL_FRICTION = 0.98
const MINECART_AIR_FRICTION = 0.95
const MINECART_POWERED_ACCEL = 0.06
const MINECART_MAX_SPEED = 0.4

const RAIL_SURFACE_OFFSET = 0.0625

const MINECART_SNAP_DISTANCE = 0.6

export type RailKind = "normal" | "powered" | "detector" | "activator"

export interface RailInfo {
  kind: RailKind
  shape: string

  powered: boolean

  dx: number
  dz: number

  slope: 0 | 1
}

export interface Minecart extends Vehicle {
  onRail?: boolean
  railKind?: RailKind
  railDirection?: { x: number; z: number }
}

const RAIL_KINDS: Record<string, RailKind> = {
  rail: "normal",
  powered_rail: "powered",
  detector_rail: "detector",
  activator_rail: "activator",
}

const CURVE_CANDIDATES: Record<string, readonly { x: number; z: number }[]> = {
  south_east: [
    { x: 0, z: 1 },
    { x: 1, z: 0 },
  ],
  south_west: [
    { x: 0, z: 1 },
    { x: -1, z: 0 },
  ],
  north_west: [
    { x: 0, z: -1 },
    { x: -1, z: 0 },
  ],
  north_east: [
    { x: 0, z: -1 },
    { x: 1, z: 0 },
  ],
}

function railInfo(block: { name: string; properties: Record<string, string> }): RailInfo | null {
  const kind = RAIL_KINDS[baseName(block.name)]
  if (!kind) return null
  const shape = block.properties.shape ?? "north_south"

  switch (shape) {
    case "north_south":
      return { kind, shape, powered: block.properties.powered === "true", dx: 0, dz: 1, slope: 0 }
    case "east_west":
      return { kind, shape, powered: block.properties.powered === "true", dx: 1, dz: 0, slope: 0 }
    case "ascending_east":
      return { kind, shape, powered: block.properties.powered === "true", dx: 1, dz: 0, slope: 1 }
    case "ascending_west":
      return { kind, shape, powered: block.properties.powered === "true", dx: -1, dz: 0, slope: 1 }
    case "ascending_north":
      return { kind, shape, powered: block.properties.powered === "true", dx: 0, dz: -1, slope: 1 }
    case "ascending_south":
      return { kind, shape, powered: block.properties.powered === "true", dx: 0, dz: 1, slope: 1 }
    default: {
      const candidates = CURVE_CANDIDATES[shape]
      if (!candidates) return null
      return {
        kind,
        shape,
        powered: block.properties.powered === "true",
        dx: candidates[0].x,
        dz: candidates[0].z,
        slope: 0,
      }
    }
  }
}

export function railUnder(world: World, position: Vec3): { info: RailInfo; x: number; y: number; z: number } | null {
  const bx = Math.floor(position.x)
  const bz = Math.floor(position.z)
  const by = Math.floor(position.y)

  for (const y of [by, by - 1, by + 1]) {
    const block = world.getBlock(bx, y, bz)
    if (!block) continue
    const info = railInfo(block)
    if (info) return { info, x: bx, y, z: bz }
  }
  return null
}

function railDirection(info: RailInfo, velocity: Vec3): { x: number; z: number } {
  const candidates = CURVE_CANDIDATES[info.shape]
  if (!candidates) return { x: info.dx, z: info.dz }
  let best = candidates[0]
  let bestDot = -Infinity
  for (const candidate of candidates) {
    const dot = velocity.x * candidate.x + velocity.z * candidate.z
    if (dot > bestDot) {
      bestDot = dot
      best = candidate
    }
  }
  return best
}

function railSurfaceY(rail: { info: RailInfo; x: number; y: number; z: number }, position: Vec3): number {
  if (rail.info.slope === 0) return rail.y + RAIL_SURFACE_OFFSET

  let frac: number
  switch (rail.info.shape) {
    case "ascending_east":
      frac = position.x - rail.x
      break
    case "ascending_west":
      frac = rail.x + 1 - position.x
      break
    case "ascending_south":
      frac = position.z - rail.z
      break
    default:
      frac = rail.z + 1 - position.z
      break
  }
  frac = Math.min(1, Math.max(0, frac))
  return rail.y + RAIL_SURFACE_OFFSET + frac
}

export function tickMinecart(cart: Minecart, world: World, powered?: boolean): void {
  const width = cart.width ?? MINECART_WIDTH
  const height = cart.height ?? MINECART_HEIGHT
  cart.width = width
  cart.height = height

  const foundRail = railUnder(world, cart.position)
  // a rail overhead while falling is a bridge above, not our rail: don't
  // snap up through the floor to it (ascending rails stay snap-able
  // because the cart isn't falling when it reaches them)
  const rail = foundRail && foundRail.y > Math.floor(cart.position.y) && cart.velocity.y < 0 ? null : foundRail
  let snapping = false

  if (rail) {
    const direction = railDirection(rail.info, cart.velocity)
    let speed = cart.velocity.x * direction.x + cart.velocity.z * direction.z
    speed *= MINECART_RAIL_FRICTION

    const energized = powered ?? rail.info.powered
    if (rail.info.kind === "powered" && energized) {
      const sign = speed < 0 ? -1 : 1
      speed = Math.max(-MINECART_MAX_SPEED, Math.min(MINECART_MAX_SPEED, speed + sign * MINECART_POWERED_ACCEL))
    }

    cart.velocity.x = direction.x * speed
    cart.velocity.z = direction.z * speed
    cart.railDirection = direction
    cart.railKind = rail.info.kind
    cart.onRail = true

    const surface = railSurfaceY(rail, cart.position)
    snapping =
      cart.position.y <= surface + MINECART_SNAP_DISTANCE && cart.position.y >= surface - MINECART_SNAP_DISTANCE
  } else {
    cart.velocity.x *= MINECART_AIR_FRICTION
    cart.velocity.z *= MINECART_AIR_FRICTION
    cart.onRail = false
    cart.railKind = undefined
    cart.railDirection = undefined
  }

  cart.velocity.y = snapping ? 0 : cart.velocity.y - MINECART_GRAVITY

  moveVehicleColliding(cart, world, width, height, 0)

  if (rail) {
    const foundNext = railUnder(world, cart.position)
    const next = foundNext && foundNext.y > Math.floor(cart.position.y) && cart.velocity.y < 0 ? null : foundNext
    if (next) {
      const surface = railSurfaceY(next, cart.position)
      if (Math.abs(cart.position.y - surface) <= MINECART_SNAP_DISTANCE) {
        cart.position.y = surface
        cart.velocity.y = 0
        cart.onGround = true
        cart.onRail = true
        cart.railKind = next.info.kind
      }
    } else {
      cart.onRail = false
    }
  }
}

function baseName(name: string): string {
  const value = name.startsWith("minecraft:") ? name.slice(10) : name
  const start = value.indexOf("[")
  return start < 0 ? value : value.slice(0, start)
}

export function applyBoatBubbleColumn(boat: Boat, world: World): boolean {
  const block = world.getBlock(Math.floor(boat.position.x), Math.floor(boat.position.y), Math.floor(boat.position.z))
  if (!block || baseName(block.name) !== "bubble_column") return false

  const above = world.getBlock(
    Math.floor(boat.position.x),
    Math.floor(boat.position.y) + 1,
    Math.floor(boat.position.z),
  )
  const covered = above !== null && !isAir(above.name)
  const down = block.properties.drag === "true"

  if (down) {
    boat.velocity.y = covered ? Math.max(-0.3, boat.velocity.y - 0.03) : Math.max(-0.9, boat.velocity.y - 0.03)
  } else {
    boat.velocity.y = covered ? Math.min(0.7, boat.velocity.y + 0.06) : Math.min(1.8, boat.velocity.y + 0.1)
  }
  return true
}

function isAir(name: string): boolean {
  const base = baseName(name)
  return base === "air" || base === "cave_air" || base === "void_air"
}

export function damageBoat(boat: Boat, amount: number): boolean {
  boat.hurtTime = 10
  boat.damage = (boat.damage ?? 0) + amount * 10
  if (boat.damage <= 40) return false
  boat.damage = 0
  return true
}

export function tickBoatTimers(boat: Boat): void {
  if (boat.hurtTime && boat.hurtTime > 0) boat.hurtTime--
  if (boat.damage && boat.damage > 0) boat.damage--
}
