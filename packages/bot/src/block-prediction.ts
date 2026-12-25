import { Blocks, type Vec3 } from "@dripleaf/protocol"
import { placementPosition, type HitResult } from "./raycast"
import type { World } from "./world"

export interface BlockPredictionWorld {
  getBlock(pos: Vec3): number | null
  setBlock(pos: Vec3, stateId: number): void
}

export interface PredictedBlockChange {
  pos: Vec3

  oldState: number

  newState: number
  seq: number
}

export interface BlockPredictionOptions {
  maxPending?: number
}

export interface PredictionResult {
  seq: number
  pos: Vec3
  stateId: number
}

interface QueuedPrediction extends PredictedBlockChange {
  serverState: number
}

const DEFAULT_MAX_PENDING = 64

function key(pos: Vec3): string {
  return `${pos.x},${pos.y},${pos.z}`
}

export class BlockPrediction {
  private seq = 1
  private readonly maxPending: number
  private readonly queue: QueuedPrediction[] = []

  constructor(
    private readonly world: BlockPredictionWorld,
    options: BlockPredictionOptions = {},
  ) {
    this.maxPending = Math.max(1, Math.floor(options.maxPending ?? DEFAULT_MAX_PENDING))
  }

  static forWorld(world: World): BlockPrediction {
    return new BlockPrediction({
      // out-of-vertical-range would read back as synthetic air from
      // World.getBlock; predictions there must not queue phantom entries
      getBlock: (pos) =>
        pos.y < world.minY || pos.y >= world.minY + world.height
          ? null
          : (world.getBlock(pos.x, pos.y, pos.z)?.stateId ?? null),
      setBlock: (pos, stateId) => world.setBlockState(pos.x, pos.y, pos.z, stateId),
    })
  }

  allocate(sequence?: number): number {
    if (sequence === undefined) return this.seq++
    if (this.queue.some((p) => p.seq === sequence))
      throw new RangeError(`prediction sequence ${sequence} is already pending`)
    if (sequence >= this.seq) this.seq = sequence + 1
    return sequence
  }

  get pending(): readonly PredictedBlockChange[] {
    return this.queue.map(({ pos, oldState, newState, seq }) => ({
      pos: { ...pos },
      oldState,
      newState,
      seq,
    }))
  }

  predict(pos: Vec3, stateId: number, seq?: number): PredictionResult | null {
    const current = this.world.getBlock(pos)
    if (current === null) return null
    const allocated = this.allocate(seq)
    seq = allocated

    const existing = this.queue.find((p) => key(p.pos) === key(pos))
    const serverState = existing ? existing.serverState : current

    const entry: QueuedPrediction = {
      pos: { ...pos },
      oldState: current,
      newState: stateId,
      seq,
      serverState,
    }
    this.queue.push(entry)
    if (current !== stateId) this.world.setBlock(pos, stateId)
    this.enforceCap()
    return { seq, pos: { ...pos }, stateId }
  }

  predictPlace(hit: HitResult, stateId: number, seq?: number): PredictionResult | null {
    return this.predict(placementPosition(hit), stateId, seq)
  }

  predictDig(pos: Vec3, seq?: number): PredictionResult | null {
    return this.predict(pos, Blocks.byName("air")!.min, seq)
  }

  handleBlockUpdate(packet: { position: Vec3; stateId: number }): void {
    this.handleServerBlock(packet.position, packet.stateId)
  }

  handleSectionBlocksUpdate(packet: {
    sectionX: number
    sectionY: number
    sectionZ: number
    blocks: { stateId: number; x: number; y: number; z: number }[]
  }): void {
    for (const block of packet.blocks) {
      this.handleServerBlock(
        {
          x: (packet.sectionX << 4) + block.x,
          y: (packet.sectionY << 4) + block.y,
          z: (packet.sectionZ << 4) + block.z,
        },
        block.stateId,
      )
    }
  }

  handleBlockChangedAck(packet: { sequence: number }): void {
    this.ack(packet.sequence)
  }

  ack(seq: number): void {
    // never settle on an ack for a sequence nobody allocated: cumulative
    // semantics only cover sequences up to the highest one handed out
    if (seq > this.seq - 1) return
    const acked = this.queue.filter((p) => p.seq <= seq).sort((a, b) => a.seq - b.seq)
    for (const entry of acked) {
      const index = this.queue.indexOf(entry)
      if (index === -1) continue
      this.queue.splice(index, 1)
      this.settle(entry)
    }
  }

  reject(seq: number): void {
    const index = this.queue.findIndex((p) => p.seq === seq)
    if (index === -1) return
    const [entry] = this.queue.splice(index, 1)
    this.settle(entry)
  }

  clear(): void {
    this.queue.length = 0
  }

  dropChunk(chunkX: number, chunkZ: number): void {
    // the chunk is gone; pending predictions for it must not settle later
    // against a reloaded chunk's authoritative state
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const pos = this.queue[i]!.pos
      if (pos.x >> 4 === chunkX && pos.z >> 4 === chunkZ) this.queue.splice(i, 1)
    }
  }

  private handleServerBlock(pos: Vec3, stateId: number): void {
    const k = key(pos)
    const matches = this.queue.filter((p) => key(p.pos) === k)
    if (matches.length === 0) {
      this.world.setBlock(pos, stateId)
      return
    }

    for (const entry of matches) entry.serverState = stateId
  }

  private settle(entry: QueuedPrediction): void {
    const newer = this.queue.some((p) => key(p.pos) === key(entry.pos))
    if (newer) return
    const current = this.world.getBlock(entry.pos)
    if (current === null || current === entry.serverState) return
    this.world.setBlock(entry.pos, entry.serverState)
  }

  private enforceCap(): void {
    while (this.queue.length > this.maxPending) {
      let oldestIndex = 0
      for (let i = 1; i < this.queue.length; i++) {
        if (this.queue[i]!.seq < this.queue[oldestIndex]!.seq) oldestIndex = i
      }
      const [oldest] = this.queue.splice(oldestIndex, 1)
      if (oldest) this.settle(oldest)
    }
  }
}
