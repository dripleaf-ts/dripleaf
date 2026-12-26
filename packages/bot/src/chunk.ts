import { BlockStates, Reader } from "@dripleaf/protocol"

export interface PalettedContainer {
  bits: number
  single: number | null
  palette: number[] | null
  longs: bigint[] | null
  valuesPerLong: number
  mask: bigint
}

export interface ChunkSection {
  blockCount: number
  blocks: PalettedContainer
  biomes: PalettedContainer
}

export class Chunk {
  overrides = new Map<number, number>()
  skyLight: (Uint8Array | null)[] = []
  blockLight: (Uint8Array | null)[] = []

  private ensureLightArrays(): void {
    const count = this.height >> 4
    // mutate in place: callers pass these arrays into applyLightArrays
    if (this.skyLight.length !== count)
      this.skyLight.splice(0, this.skyLight.length, ...Array<Uint8Array | null>(count).fill(null))
    if (this.blockLight.length !== count)
      this.blockLight.splice(0, this.blockLight.length, ...Array<Uint8Array | null>(count).fill(null))
  }

  // masks cover sectionCount + 2 light sections (one padding section below
  // minY and one above maxY); bit i maps to real section i - 1, and arrays
  // for padding bits are consumed but not stored
  private applyLightArrays(
    target: (Uint8Array | null)[],
    mask: Uint8Array,
    emptyMask: Uint8Array,
    arrays: readonly Uint8Array[],
  ): void {
    this.ensureLightArrays()
    const sectionCount = this.height >> 4
    let cursor = 0
    const bit = (bytes: Uint8Array, i: number) => ((bytes[i >> 3] ?? 0) >> (i & 7)) & 1
    for (let i = 0; i < sectionCount + 2; i++) {
      const realIndex = i - 1
      const inRange = realIndex >= 0 && realIndex < sectionCount
      if (bit(mask, i)) {
        const array = arrays[cursor++]
        if (inRange && array) target[realIndex] = array
      } else if (bit(emptyMask, i)) {
        if (inRange) target[realIndex] = null
      }
    }
  }

  setLightData(light: {
    skyLightMask: Uint8Array
    blockLightMask: Uint8Array
    emptySkyLightMask: Uint8Array
    emptyBlockLightMask: Uint8Array
    skyLight: readonly Uint8Array[]
    blockLight: readonly Uint8Array[]
  }): void {
    this.applyLightArrays(this.skyLight, light.skyLightMask, light.emptySkyLightMask, light.skyLight)
    this.applyLightArrays(this.blockLight, light.blockLightMask, light.emptyBlockLightMask, light.blockLight)
  }

  applyLightUpdate(light: {
    skyLightMask: Uint8Array
    blockLightMask: Uint8Array
    emptySkyLightMask: Uint8Array
    emptyBlockLightMask: Uint8Array
    skyLight: readonly Uint8Array[]
    blockLight: readonly Uint8Array[]
  }): void {
    this.setLightData(light)
  }

  private lightAt(arrays: (Uint8Array | null)[], x: number, y: number, z: number): number {
    const relativeY = y - this.minY
    const section = arrays[relativeY >> 4]
    if (!section) return 0
    const index = (((relativeY & 15) << 8) | ((z & 15) << 4) | (x & 15)) >> 1
    const byte = section[index] ?? 0
    const at = ((relativeY & 15) << 8) | ((z & 15) << 4) | (x & 15)
    return at & 1 ? byte >> 4 : byte & 0x0f
  }

  getSkyLight(x: number, y: number, z: number): number {
    return this.lightAt(this.skyLight, x, y, z)
  }

  getBlockLight(x: number, y: number, z: number): number {
    return this.lightAt(this.blockLight, x, y, z)
  }

  constructor(
    readonly x: number,
    readonly z: number,
    readonly sections: (ChunkSection | null)[],
    readonly minY: number,
    readonly height: number,
  ) {}

  localIndex(x: number, y: number, z: number): number {
    const section = (y - this.minY) >> 4
    const localY = (y - this.minY) & 15
    return (section << 12) | (localY << 8) | (z << 4) | x
  }

  getBlockState(x: number, y: number, z: number): number {
    const index = this.localIndex(x, y, z)
    const override = this.overrides.get(index)
    if (override !== undefined) return override
    const localY = (y - this.minY) & 15
    const section = this.sections[(y - this.minY) >> 4]
    if (!section) return 0
    return readPaletted(section.blocks, (localY << 8) | (z << 4) | x)
  }

  setBlockState(x: number, y: number, z: number, stateId: number): void {
    const index = this.localIndex(x, y, z)
    const current = this.getBlockState(x, y, z)
    const localY = (y - this.minY) & 15
    const section = this.sections[(y - this.minY) >> 4]
    const paletted = section ? readPaletted(section.blocks, (localY << 8) | (z << 4) | x) : 0
    // reverting to the paletted value drops the override instead of
    // accumulating dead entries
    if (stateId === paletted) this.overrides.delete(index)
    else this.overrides.set(index, stateId)
    if (section) section.blockCount += Number(!isAir(stateId)) - Number(!isAir(current))
  }

  getBiome(x: number, y: number, z: number): number | null {
    const relativeY = y - this.minY
    if (relativeY < 0 || relativeY >= this.height) return null
    const section = this.sections[relativeY >> 4]
    if (!section) return null
    const index = (((relativeY & 15) >> 2) << 4) | (((z & 15) >> 2) << 2) | ((x & 15) >> 2)
    return readPaletted(section.biomes, index)
  }

  setBiomes(containers: PalettedContainer[]): void {
    for (let i = 0; i < this.sections.length; i++) {
      const biomes = containers[i]
      const section = this.sections[i]
      if (biomes && section) section.biomes = biomes
    }
  }
}

function isAir(stateId: number): boolean {
  const name = BlockStates.byId[stateId]?.name
  return name === "air" || name === "cave_air" || name === "void_air"
}

function readPaletted(container: PalettedContainer, index: number): number {
  if (container.single !== null) return container.single
  const longs = container.longs
  if (!longs) return 0
  const longIndex = Math.floor(index / container.valuesPerLong)
  const long = longs[longIndex]
  if (long === undefined) return 0
  const slot = index % container.valuesPerLong
  const value = Number((long >> BigInt(slot * container.bits)) & container.mask)
  return container.palette?.[value] ?? value
}

function readContainer(reader: Reader, maxIndirect: number, size: number): PalettedContainer {
  const bits = reader.readU8()
  if (bits === 0) {
    const single = reader.readVarInt()
    return { bits: 0, single, palette: null, longs: null, valuesPerLong: 0, mask: 0n }
  }
  if (bits > 32) throw new Error(`invalid paletted container bits ${bits}`)
  let palette: number[] | null = null
  if (bits <= maxIndirect) {
    const paletteLength = reader.readVarInt()
    if (paletteLength > 2 ** bits) throw new Error(`palette length ${paletteLength} exceeds ${bits} bits`)
    palette = []
    for (let i = 0; i < paletteLength; i++) palette.push(reader.readVarInt())
  }
  const valuesPerLong = Math.floor(64 / bits)
  const longCount = Math.ceil(size / valuesPerLong)
  const longs: bigint[] = []
  for (let i = 0; i < longCount; i++) longs.push(reader.readI64())
  return { bits, single: null, palette, longs, valuesPerLong, mask: (1n << BigInt(bits)) - 1n }
}

export function decodeChunkData(data: Uint8Array, _minY: number, height: number): (ChunkSection | null)[] {
  const reader = new Reader(data)
  const sectionCount = height >> 4
  const sections: (ChunkSection | null)[] = []
  for (let i = 0; i < sectionCount; i++) {
    const blockCount = reader.readI16()
    reader.readI16()
    const blocks = readContainer(reader, 8, 4096)
    const biomes = readContainer(reader, 3, 64)
    sections.push({ blockCount, blocks, biomes })
  }
  if (reader.remaining > 0) throw new Error(`chunk data had ${reader.remaining} trailing bytes`)
  return sections
}

export function decodeChunkBiomes(data: Uint8Array, height: number): PalettedContainer[] {
  const reader = new Reader(data)
  const containers: PalettedContainer[] = []
  for (let i = 0; i < height >> 4; i++) containers.push(readContainer(reader, 3, 64))
  if (reader.remaining > 0) throw new Error(`chunk biomes had ${reader.remaining} trailing bytes`)
  return containers
}
