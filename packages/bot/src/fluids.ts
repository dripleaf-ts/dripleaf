import type { Block, World } from "./world"

export type FluidKind = "empty" | "water" | "lava"

export interface Fluid {
  kind: FluidKind

  height: number
  waterlogged: boolean
  falling: boolean
}

const EMPTY: Fluid = { kind: "empty", height: 0, waterlogged: false, falling: false }

const WATER_PLANTS = new Set(["bubble_column", "seagrass", "tall_seagrass", "kelp", "kelp_plant"])

const WATER_FIRST = 89
const LAVA_FIRST = 105
const WATER_LEVELS = 16

function parseName(name: string): { base: string; props: Map<string, string> } {
  const value = name.startsWith("minecraft:") ? name.slice(10) : name
  const start = value.indexOf("[")
  if (start < 0) return { base: value, props: new Map() }
  const props = new Map<string, string>()
  for (const pair of value.slice(start + 1, value.endsWith("]") ? -1 : undefined).split(",")) {
    const [key, val] = pair.split("=")
    if (key) props.set(key.trim(), (val ?? "").trim())
  }
  return { base: value.slice(0, start), props }
}

function levelHeight(stateId: number, first: number): { height: number; falling: boolean } {
  const level = stateId - first
  if (level < 0 || level >= WATER_LEVELS) return { height: 8 / 9, falling: false }

  if (level >= 8) return { height: 1, falling: true }
  return { height: (8 - level) / 9, falling: false }
}

export function fluidFromBlock(block: Pick<Block, "name" | "stateId"> & Partial<Pick<Block, "properties">>): Fluid {
  const { base, props } = parseName(block.name)

  const waterlogged =
    props.get("waterlogged") === "true" || block.properties?.waterlogged === "true" || base.startsWith("waterlogged_")

  if (base === "water" || waterlogged || WATER_PLANTS.has(base)) {
    const height = base === "water" ? levelHeight(block.stateId, WATER_FIRST) : { height: 8 / 9, falling: false }
    return { kind: "water", height: height.height, waterlogged, falling: height.falling }
  }
  if (base === "lava") {
    const height = levelHeight(block.stateId, LAVA_FIRST)
    return { kind: "lava", height: height.height, waterlogged: false, falling: height.falling }
  }
  return EMPTY
}

export function fluidAt(world: World, x: number, y: number, z: number): Fluid {
  const block = world.getBlock(x, y, z)
  return block ? fluidFromBlock(block) : EMPTY
}

export function isWater(fluid: Fluid | null | undefined): boolean {
  return fluid?.kind === "water"
}

export function isLava(fluid: Fluid | null | undefined): boolean {
  return fluid?.kind === "lava"
}

export function isFluidSource(fluid: Fluid): boolean {
  return !fluid.falling && fluid.height >= 8 / 9 - 1e-6
}

export function fluidSurfaceHeight(world: World, x: number, y: number, z: number): number {
  const fluid = fluidAt(world, x, y, z)
  if (fluid.kind !== "water") return 0
  return fluidAt(world, x, y + 1, z).kind === "water" ? 1 : fluid.height
}

export function fluidHeightAt(world: World, x: number, y: number, z: number): number {
  return fluidAt(world, x, y, z).height
}
