import { BlockStates, FULL_SHAPE } from "@dripleaf/protocol"
import type { World } from "./world"

export function clipAxis(
  world: World,
  position: { x: number; y: number; z: number },
  axis: "x" | "y" | "z",
  amount: number,
  half: number,
  height: number,
  epsilon: number,
): { next: { x: number; y: number; z: number }; hit: boolean } {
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
        const block = world.blockAt(x, y, z)
        if (!block) continue
        for (const box of BlockStates.byId[block.stateId]?.collisionBoxes ?? FULL_SHAPE) {
          const bx0 = x + box.minX
          const bx1 = x + box.maxX
          const by0 = y + box.minY
          const by1 = y + box.maxY
          const bz0 = z + box.minZ
          const bz1 = z + box.maxZ

          if (axis === "x") {
            if (by1 <= y0 + epsilon || by0 >= y1 - epsilon) continue
            if (bz1 <= z0 + epsilon || bz0 >= z1 - epsilon) continue
          } else if (axis === "y") {
            if (bx1 <= x0 + epsilon || bx0 >= x1 - epsilon) continue
            if (bz1 <= z0 + epsilon || bz0 >= z1 - epsilon) continue
          } else {
            if (bx1 <= x0 + epsilon || bx0 >= x1 - epsilon) continue
            if (by1 <= y0 + epsilon || by0 >= y1 - epsilon) continue
          }

          if (amount > 0) {
            const face = axis === "x" ? bx0 : axis === "y" ? by0 : bz0
            const behind = axis === "x" ? bx1 <= x0 + epsilon : axis === "y" ? by1 <= y0 + epsilon : bz1 <= z0 + epsilon
            if (behind) continue
            const clamped = Math.min(next[axis], face - size)
            if (clamped === next[axis]) continue
            next[axis] = clamped
          } else {
            const face = axis === "x" ? bx1 : axis === "y" ? by1 : bz1
            const behind = axis === "x" ? bx0 >= x1 - epsilon : axis === "y" ? by0 >= y1 - epsilon : bz0 >= z1 - epsilon
            if (behind) continue
            const clamped = Math.max(next[axis], face + (axis === "y" ? 0 : half + epsilon))
            if (clamped === next[axis]) continue
            next[axis] = clamped
          }
          hit = true
        }
      }
    }
  }

  return { next, hit }
}
