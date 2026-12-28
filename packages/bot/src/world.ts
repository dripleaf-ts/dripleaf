import {
  Blocks,
  BlockStates,
  PlayServerboundPlayerActionPacket,
  PlayServerboundUseItemOnPacket,
  PlayServerboundSignUpdatePacket,
  PlayServerboundRenameItemPacket,
  PlayServerboundSetBeaconPacket,
  type ChunkData,
  type NbtValue,
  type UpdateLight,
  type SendablePacket,
  type Vec3,
} from "@dripleaf/protocol"
import { Chunk, decodeChunkBiomes, decodeChunkData } from "./chunk"
import type { Hand } from "./entity-view"

interface BlockConnection {
  send(packet: SendablePacket<"toServer">): void
  nextSequence(sequence?: number): number
  queryTags?(position: Vec3): Promise<NbtValue>
}

export interface BlockUseOptions {
  face?: BlockFace | number
  hand?: Hand | number
  cursor?: Vec3
  insideBlock?: boolean
  worldBorderHit?: boolean
  sequence?: number
}

export enum BlockFace {
  Down = 0,
  Up = 1,
  North = 2,
  South = 3,
  West = 4,
  East = 5,
}

export class Block {
  readonly kind: "block" | "container" | "chest" | "workstation" = "block"

  constructor(
    public x: number,
    public y: number,
    public z: number,
    public stateId: number,
    public name: string,
    public solid: boolean,
    private readonly connection?: BlockConnection,
  ) {}

  get properties(): Readonly<Partial<Record<string, string>>> {
    return BlockStates.byId[this.stateId]?.properties ?? {}
  }

  queryNbt(): Promise<NbtValue> {
    const connection = this.getConnection()
    if (!connection.queryTags) throw new Error("block query transport is not configured")
    return connection.queryTags({ x: this.x, y: this.y, z: this.z })
  }

  get attached(): boolean {
    return this.connection !== undefined
  }

  startDigging(face = 1): void {
    this.dig(0, face)
  }

  abortDigging(face = 1): void {
    this.dig(1, face)
  }

  finishDigging(face = 1): void {
    this.dig(3, face)
  }

  use(options?: BlockUseOptions): void
  use(face?: number, hand?: number): void
  use(options: BlockUseOptions | number = {}, hand = 0): void {
    const connection = this.getConnection()
    const fields = typeof options === "number" ? { face: options, hand } : options
    const cursor = fields.cursor ?? { x: 0.5, y: 0.5, z: 0.5 }
    const sequence = connection.nextSequence(fields.sequence)
    connection.send(
      new PlayServerboundUseItemOnPacket({
        hand: fields.hand ?? 0,
        location: { x: this.x, y: this.y, z: this.z },
        direction: fields.face ?? 1,
        cursorX: cursor.x,
        cursorY: cursor.y,
        cursorZ: cursor.z,
        insideBlock: fields.insideBlock ?? false,
        worldBorderHit: fields.worldBorderHit ?? false,
        sequence: fields.sequence ?? sequence,
      }),
    )
  }

  place(options?: BlockUseOptions): void
  place(face?: number, hand?: number): void
  place(options: BlockUseOptions | number = {}, hand = 0): void {
    if (typeof options === "number") this.use(options, hand)
    else this.use(options)
  }

  private dig(status: number, face: number): void {
    const connection = this.getConnection()
    connection.send(
      new PlayServerboundPlayerActionPacket({
        status,
        location: { x: this.x, y: this.y, z: this.z },
        face,
        sequence: connection.nextSequence(),
      }),
    )
  }

  protected getConnection(): BlockConnection {
    if (!this.connection) throw new Error("block interaction transport is not configured")
    return this.connection
  }
}

export class OpenableBlock extends Block {
  open(options?: BlockUseOptions): void
  open(face?: number, hand?: number): void
  open(options: BlockUseOptions | number = {}, hand = 0): void {
    if (typeof options === "number") this.use(options, hand)
    else this.use(options)
  }
}

export class ContainerBlock extends OpenableBlock {
  override readonly kind: "container" | "chest" = "container"
}

export class ChestBlock extends ContainerBlock {
  override readonly kind = "chest"
}

export class WorkstationBlock extends OpenableBlock {
  override readonly kind = "workstation"
}

export class SignBlock extends Block {
  updateText(lines: readonly string[], slot = 0): void {
    const padded = [...lines.slice(0, 4)]
    while (padded.length < 4) padded.push("")
    this.getConnection().send(
      new PlayServerboundSignUpdatePacket({
        position: { x: this.x, y: this.y, z: this.z },
        lines: padded,
        slot: slot === 0 ? 1 : 0,
      }),
    )
  }
}

export class HangingSignBlock extends SignBlock {}

export class AnvilBlock extends WorkstationBlock {
  rename(name: string): void {
    this.getConnection().send(new PlayServerboundRenameItemPacket({ name }))
  }
}

export class BeaconBlock extends WorkstationBlock {
  setEffect(primary: number | null, secondary: number | null = null): void {
    this.getConnection().send(new PlayServerboundSetBeaconPacket({ primary, secondary }))
  }
}

export class BlockEntity {
  constructor(
    public x: number,
    public y: number,
    public z: number,
    public type: number,
    public nbt: NbtValue | null,
  ) {}
}

export class World {
  readonly chunks = new Map<string, Chunk>()
  private readonly chunkWaiters = new Map<string, Set<(result: Chunk | Error) => void>>()

  readonly blockEntities = new Map<string, Map<string, BlockEntity>>()

  private connection?: BlockConnection

  constructor(
    public minY = -64,
    public height = 384,
  ) {}

  setConnection(
    send: (packet: SendablePacket<"toServer">) => void,
    nextSequence: (sequence?: number) => number,
    queryTags?: (position: Vec3) => Promise<NbtValue>,
  ): void {
    this.connection = { send, nextSequence, queryTags }
  }

  setDimension(minY: number, height: number): void {
    if (this.minY === minY && this.height === height) return
    this.minY = minY
    this.height = height
    this.clear()
  }

  clear(reason = new Error("world cleared while waiting for chunk")): void {
    this.chunks.clear()
    this.blockEntities.clear()
    for (const waiters of this.chunkWaiters.values()) for (const finish of waiters) finish(reason)
  }

  loadChunk(packet: ChunkData): Chunk {
    const sections = decodeChunkData(packet.data, this.minY, this.height)
    const chunk = new Chunk(packet.x, packet.z, sections, this.minY, this.height)
    chunk.setLightData(packet)
    const key = `${packet.x},${packet.z}`
    this.chunks.set(key, chunk)

    const entities = new Map<string, BlockEntity>()
    for (const entity of packet.blockEntities) {
      const blockEntity = new BlockEntity(
        (packet.x << 4) + entity.x,
        entity.y,
        (packet.z << 4) + entity.z,
        entity.type,
        entity.nbt,
      )
      entities.set(`${entity.x},${entity.y},${entity.z}`, blockEntity)
    }
    this.blockEntities.set(key, entities)
    if (sections.some(Boolean)) for (const finish of this.chunkWaiters.get(key) ?? []) finish(chunk)
    return chunk
  }

  unloadChunk(x: number, z: number): void {
    const key = `${x},${z}`
    this.chunks.delete(key)
    this.blockEntities.delete(key)
  }

  getChunk(x: number, z: number): Chunk | undefined {
    return this.chunks.get(`${Math.floor(x / 16)},${Math.floor(z / 16)}`)
  }

  isLoadedAt(x: number, z: number): boolean {
    return this.getChunk(x, z)?.sections.some(Boolean) ?? false
  }

  waitForChunk(
    position: Pick<Vec3, "x" | "z">,
    { timeout = 30_000, signal }: { timeout?: number; signal?: AbortSignal } = {},
  ): Promise<Chunk> {
    if (signal?.aborted) return Promise.reject(signal.reason)
    if (!Number.isFinite(timeout) || timeout < 0 || timeout > 2_147_483_647) {
      return Promise.reject(new RangeError("timeout must be between 0 and 2147483647 milliseconds"))
    }
    const x = Math.floor(position.x)
    const z = Math.floor(position.z)
    if (x !== (x | 0) || z !== (z | 0)) {
      return Promise.reject(new RangeError("chunk position must be within the signed 32-bit block coordinate range"))
    }
    const key = `${x >> 4},${z >> 4}`
    const loaded = this.chunks.get(key)
    if (loaded?.sections.some(Boolean)) return Promise.resolve(loaded)
    return new Promise((resolve, reject) => {
      const waiters = this.chunkWaiters.get(key) ?? new Set<(result: Chunk | Error) => void>()
      const cleanup = () => {
        clearTimeout(timer)
        signal?.removeEventListener("abort", abort)
        waiters.delete(finish)
        if (!waiters.size) this.chunkWaiters.delete(key)
      }
      const finish = (result: Chunk | Error) => {
        cleanup()
        if (result instanceof Error) reject(result)
        else resolve(result)
      }
      const abort = () => {
        cleanup()
        reject(signal?.reason)
      }
      const timer = setTimeout(() => {
        cleanup()
        reject(new Error(`timed out waiting for chunk ${key}`))
      }, timeout)
      waiters.add(finish)
      this.chunkWaiters.set(key, waiters)
      signal?.addEventListener("abort", abort, { once: true })
    })
  }

  findBlock(name: string, { center, radius = 16 }: { center: Vec3; radius?: number }): Block | undefined {
    if (!Number.isFinite(radius) || radius < 0) throw new RangeError("radius must be finite and non-negative")
    if (![center.x, center.y, center.z].every(Number.isFinite)) {
      throw new RangeError("center must contain finite coordinates")
    }
    const range = Blocks.byName[name]
    if (!range) return undefined
    let nearest: Block | undefined
    let best = radius
    for (const chunk of this.chunks.values()) {
      const baseX = chunk.x * 16
      const baseZ = chunk.z * 16
      const top = chunk.minY + Math.min(chunk.height, chunk.sections.length * 16) - 1
      for (let x = Math.max(baseX, Math.ceil(center.x - radius)); x <= Math.min(baseX + 15, center.x + radius); x++) {
        for (let z = Math.max(baseZ, Math.ceil(center.z - radius)); z <= Math.min(baseZ + 15, center.z + radius); z++) {
          const horizontal = Math.hypot(x - center.x, z - center.z)
          if (horizontal > best) continue
          for (let y = Math.max(chunk.minY, Math.ceil(center.y - radius)); y <= Math.min(top, center.y + radius); y++) {
            if (!chunk.sections[(y - chunk.minY) >> 4]) continue
            const distance = Math.hypot(horizontal, y - center.y)
            if (distance > best || (nearest && distance === best)) continue
            const id = chunk.getBlockState(x & 15, y, z & 15)
            if (id < range.min || id > range.max) continue
            nearest = this.blockAt(x, y, z)
            best = distance
          }
        }
      }
    }
    return nearest
  }

  blockAt(
    pos: Vec3,
  ):
    | Block
    | ContainerBlock
    | ChestBlock
    | WorkstationBlock
    | SignBlock
    | HangingSignBlock
    | AnvilBlock
    | BeaconBlock
    | undefined
  blockAt(
    x: number,
    y: number,
    z: number,
  ):
    | Block
    | ContainerBlock
    | ChestBlock
    | WorkstationBlock
    | SignBlock
    | HangingSignBlock
    | AnvilBlock
    | BeaconBlock
    | undefined
  blockAt(
    a: Vec3 | number,
    y?: number,
    z?: number,
  ):
    | Block
    | ContainerBlock
    | ChestBlock
    | WorkstationBlock
    | SignBlock
    | HangingSignBlock
    | AnvilBlock
    | BeaconBlock
    | undefined {
    const x = Math.floor(typeof a === "number" ? a : a.x)
    const blockY = Math.floor(typeof a === "number" ? y! : a.y)
    const blockZ = Math.floor(typeof a === "number" ? z! : a.z)
    if (!Number.isFinite(x) || !Number.isFinite(blockY) || !Number.isFinite(blockZ)) return undefined
    if (blockY < this.minY || blockY >= this.minY + this.height) {
      return new Block(x, blockY, blockZ, Blocks.byName["air"]!.min, "air", false, this.connection)
    }
    const chunk = this.getChunk(x, blockZ)
    if (!chunk) return undefined
    const stateId = chunk.getBlockState(x & 15, blockY, blockZ & 15)
    const range = Blocks.byStateId[stateId]
    const name = range?.name ?? "unknown"
    const args = [x, blockY, blockZ, stateId, name, range?.shape === 1] as const
    if (name.includes("hanging_sign")) return new HangingSignBlock(...args, this.connection)
    if (name.endsWith("_sign")) return new SignBlock(...args, this.connection)
    if (name.endsWith("anvil")) return new AnvilBlock(...args, this.connection)
    if (name === "beacon") return new BeaconBlock(...args, this.connection)
    if (name === "chest" || name === "trapped_chest" || name === "ender_chest") {
      return new ChestBlock(...args, this.connection)
    }
    if (CONTAINER_BLOCKS.has(name)) {
      return new ContainerBlock(...args, this.connection)
    }
    if (WORKSTATION_BLOCKS.has(name)) return new WorkstationBlock(...args, this.connection)
    return new Block(...args, this.connection)
  }

  setBlockState(x: number, y: number, z: number, stateId: number): void {
    const chunkKey = `${x >> 4},${z >> 4}`
    const chunk = this.chunks.get(chunkKey)
    const previous = chunk?.getBlockState(x & 15, y, z & 15)
    chunk?.setBlockState(x & 15, y, z & 15, stateId)
    // state-only changes (facing, lit, power) keep the block entity;
    // only a different block type loses it
    if (previous !== undefined && Blocks.byStateId[previous]?.name !== Blocks.byStateId[stateId]?.name) {
      this.blockEntities.get(chunkKey)?.delete(localEntityKey(x, y, z))
    }
  }

  isSolid(x: number, y: number, z: number): boolean {
    const block = this.blockAt(x, y, z)
    return block?.solid ?? false
  }

  getBiome(x: number, y: number, z: number): number | null {
    if (!Number.isFinite(y) || y < this.minY || y >= this.minY + this.height) return null
    return this.getChunk(x, z)?.getBiome(Math.floor(x) & 15, Math.floor(y), Math.floor(z) & 15) ?? null
  }

  applyLightUpdate(packet: UpdateLight): void {
    const chunk = this.chunks.get(`${packet.x},${packet.z}`)
    if (!chunk) return
    chunk.applyLightUpdate(packet)
  }

  getSkyLight(x: number, y: number, z: number): number | null {
    if (!Number.isFinite(y) || y < this.minY || y >= this.minY + this.height) return null
    return this.getChunk(x, z)?.getSkyLight(Math.floor(x) & 15, Math.floor(y), Math.floor(z) & 15) ?? null
  }

  getBlockLight(x: number, y: number, z: number): number | null {
    if (!Number.isFinite(y) || y < this.minY || y >= this.minY + this.height) return null
    return this.getChunk(x, z)?.getBlockLight(Math.floor(x) & 15, Math.floor(y), Math.floor(z) & 15) ?? null
  }

  getLightLevel(x: number, y: number, z: number): number | null {
    const sky = this.getSkyLight(x, y, z)
    if (sky === null) return null
    return Math.max(sky, this.getBlockLight(x, y, z) ?? 0)
  }

  applyChunkBiomes(packet: { chunks: { x: number; z: number; buffer: Uint8Array }[] }): void {
    for (const update of packet.chunks) {
      const chunk = this.chunks.get(`${update.x},${update.z}`)
      if (!chunk) continue
      chunk.setBiomes(decodeChunkBiomes(update.buffer, this.height))
    }
  }

  getBlockEntity(x: number, y: number, z: number): BlockEntity | null {
    const chunkKey = `${x >> 4},${z >> 4}`
    if (!this.chunks.has(chunkKey)) return null
    return this.blockEntities.get(chunkKey)?.get(localEntityKey(x, y, z)) ?? null
  }

  setBlockEntity(packet: { position: Vec3; type: number; nbt: NbtValue }): BlockEntity | null {
    const { x, y, z } = packet.position
    const chunkKey = `${x >> 4},${z >> 4}`
    if (!this.chunks.has(chunkKey)) return null
    let entities = this.blockEntities.get(chunkKey)
    if (!entities) {
      entities = new Map()
      this.blockEntities.set(chunkKey, entities)
    }
    const entity = new BlockEntity(x, y, z, packet.type, packet.nbt)
    entities.set(localEntityKey(x, y, z), entity)
    return entity
  }

  removeBlockEntity(x: number, y: number, z: number): void {
    this.blockEntities.get(`${x >> 4},${z >> 4}`)?.delete(localEntityKey(x, y, z))
  }
}

const CONTAINER_BLOCKS = new Set([
  "barrel",
  "blast_furnace",
  "brewing_stand",
  "crafter",
  "dispenser",
  "dropper",
  "furnace",
  "hopper",
  "smoker",
  "shulker_box",
  ...[
    "white",
    "orange",
    "magenta",
    "light_blue",
    "yellow",
    "lime",
    "pink",
    "gray",
    "light_gray",
    "cyan",
    "purple",
    "blue",
    "brown",
    "green",
    "red",
    "black",
  ].map((color) => `${color}_shulker_box`),
])

const WORKSTATION_BLOCKS = new Set([
  "cartography_table",
  "enchanting_table",
  "grindstone",
  "lectern",
  "loom",
  "smithing_table",
  "stonecutter",
  "crafting_table",
])

function localEntityKey(x: number, y: number, z: number): string {
  return `${x & 15},${y},${z & 15}`
}
