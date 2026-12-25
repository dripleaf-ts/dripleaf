import type { AABB, Vec3 } from "@dripleaf/protocol"
import { BlockStates, FULL_SHAPE } from "@dripleaf/protocol"
import type { World } from "./world"

export type BlockDirection = 0 | 1 | 2 | 3 | 4 | 5

export const DIRECTION_NORMALS: Record<BlockDirection, Vec3> = {
  0: { x: 0, y: -1, z: 0 },
  1: { x: 0, y: 1, z: 0 },
  2: { x: 0, y: 0, z: -1 },
  3: { x: 0, y: 0, z: 1 },
  4: { x: -1, y: 0, z: 0 },
  5: { x: 1, y: 0, z: 0 },
}

export interface HitResult {
  position: Vec3

  face: BlockDirection

  point: Vec3

  distance: number
}

const NEGATIVE_FACE: readonly BlockDirection[] = [4, 0, 2]
const POSITIVE_FACE: readonly BlockDirection[] = [5, 1, 3]

const EPSILON = 1e-9

export function raycast(world: World, origin: Vec3, direction: Vec3, maxDistance: number): HitResult | null {
  const length = Math.hypot(direction.x, direction.y, direction.z)
  if (length < EPSILON || maxDistance <= 0) return null

  const dir = { x: direction.x / length, y: direction.y / length, z: direction.z / length }
  const end = {
    x: origin.x + dir.x * maxDistance,
    y: origin.y + dir.y * maxDistance,
    z: origin.z + dir.z * maxDistance,
  }

  const minX = Math.floor(Math.min(origin.x, end.x))
  const minY = Math.floor(Math.min(origin.y, end.y))
  const minZ = Math.floor(Math.min(origin.z, end.z))
  // ceil(max)-1: when the ray ends exactly on a boundary, the final cell
  // is on the min side of it and floor(max) would include the wrong cell
  const maxX = Math.max(minX, Math.ceil(Math.max(origin.x, end.x)) - 1)
  const maxY = Math.max(minY, Math.ceil(Math.max(origin.y, end.y)) - 1)
  const maxZ = Math.max(minZ, Math.ceil(Math.max(origin.z, end.z)) - 1)

  let best: HitResult | null = null
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        const block = world.blockAt(x, y, z)
        if (!block) continue
        for (const box of BlockStates.byId[block.stateId]?.outlineBoxes ?? FULL_SHAPE) {
          const hit = clipBox(origin, dir, maxDistance, box, { x, y, z })
          if (hit && (!best || hit.distance < best.distance)) best = hit
        }
      }
    }
  }
  return best
}

export function raycastFromLook(
  world: World,
  eye: Vec3,
  yaw: number,
  pitch: number,
  distance: number,
): HitResult | null {
  const yawRad = (yaw * Math.PI) / 180
  const pitchRad = (pitch * Math.PI) / 180
  const cosPitch = Math.cos(pitchRad)
  const direction = {
    x: -Math.sin(yawRad) * cosPitch,
    y: -Math.sin(pitchRad),
    z: Math.cos(yawRad) * cosPitch,
  }
  return raycast(world, eye, direction, distance)
}

export function placementPosition(hit: HitResult): Vec3 {
  const normal = DIRECTION_NORMALS[hit.face]
  return {
    x: hit.position.x + normal.x,
    y: hit.position.y + normal.y,
    z: hit.position.z + normal.z,
  }
}

export function canPlaceAt(world: World, hit: HitResult): boolean {
  const pos = placementPosition(hit)
  const block = world.blockAt(pos.x, pos.y, pos.z)
  if (!block) return false
  return (
    block.stateId === 0 ||
    block.name === "air" ||
    block.name === "cave_air" ||
    block.name === "void_air" ||
    block.name === "water" ||
    block.name === "lava"
  )
}

export interface BlockPlacePayload {
  hand: number
  location: Vec3
  direction: BlockDirection
  cursorX: number
  cursorY: number
  cursorZ: number
  insideBlock: boolean
  worldBorderHit: boolean
  sequence: number
}

export function buildBlockPlacePayload(hit: HitResult, hand: number, sequence: number): BlockPlacePayload {
  return {
    hand,
    location: hit.position,
    direction: hit.face,
    cursorX: clamp01(hit.point.x - hit.position.x),
    cursorY: clamp01(hit.point.y - hit.position.y),
    cursorZ: clamp01(hit.point.z - hit.position.z),
    insideBlock: false,
    worldBorderHit: false,
    sequence,
  }
}

function clipBox(origin: Vec3, dir: Vec3, maxDistance: number, box: AABB, pos: Vec3): HitResult | null {
  const mins = [box.minX + pos.x, box.minY + pos.y, box.minZ + pos.z]
  const maxs = [box.maxX + pos.x, box.maxY + pos.y, box.maxZ + pos.z]
  const o = [origin.x, origin.y, origin.z]
  const d = [dir.x, dir.y, dir.z]

  let tMin = -Infinity
  let tMax = Infinity
  let axis = -1

  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < EPSILON) {
      if (o[a] < mins[a] || o[a] > maxs[a]) return null
      continue
    }
    let t1 = (mins[a] - o[a]) / d[a]
    let t2 = (maxs[a] - o[a]) / d[a]
    if (t1 > t2) [t1, t2] = [t2, t1]
    if (t1 > tMin) {
      tMin = t1
      axis = a
    }
    if (t2 < tMax) tMax = t2
    if (tMin > tMax) return null
  }

  if (tMax < 0 || tMin > maxDistance) return null

  if (tMin < 0 || axis === -1) {
    return {
      position: { x: pos.x, y: pos.y, z: pos.z },
      face: nearestFace(dir),
      point: { x: origin.x, y: origin.y, z: origin.z },
      distance: 0,
    }
  }

  const face = d[axis] > 0 ? NEGATIVE_FACE[axis] : POSITIVE_FACE[axis]
  return {
    position: { x: pos.x, y: pos.y, z: pos.z },
    face,
    point: { x: o[0] + d[0] * tMin, y: o[1] + d[1] * tMin, z: o[2] + d[2] * tMin },
    distance: tMin,
  }
}

function nearestFace(dir: Vec3): BlockDirection {
  const ax = Math.abs(dir.x)
  const ay = Math.abs(dir.y)
  const az = Math.abs(dir.z)
  if (ax >= ay && ax >= az) return dir.x > 0 ? NEGATIVE_FACE[0] : POSITIVE_FACE[0]
  if (ay >= az) return dir.y > 0 ? NEGATIVE_FACE[1] : POSITIVE_FACE[1]
  return dir.z > 0 ? NEGATIVE_FACE[2] : POSITIVE_FACE[2]
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value
}
