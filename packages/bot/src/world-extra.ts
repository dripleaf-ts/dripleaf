import type { TimeUpdate } from "@dripleaf/protocol"

export interface ClockState {
  time: bigint
  partialTick: number
  rate: number
}

export interface TickingState {
  tickRate: number
  frozen: boolean
}

export interface ChunkCacheCenter {
  x: number
  z: number
}

export const GameEventReason = {
  startRaining: 1,
  stopRaining: 2,
  rainLevelChange: 7,
  thunderLevelChange: 8,
} as const

export class WorldEnvironment {
  private _rainLevel = 0
  private _thunderLevel = 0
  private _gameTime = 0n
  private readonly _clocks = new Map<number, ClockState>()
  private _ticking: TickingState = { tickRate: 20, frozen: false }
  private _simulationDistance = 0
  private _chunkCacheCenter: ChunkCacheCenter = { x: 0, z: 0 }
  private _chunkCacheRadius = 0

  get rainLevel(): number {
    return this._rainLevel
  }

  get thunderLevel(): number {
    return this._thunderLevel
  }

  get raining(): boolean {
    return this._rainLevel > 0
  }

  get thundering(): boolean {
    return this._thunderLevel > 0
  }

  get gameTime(): bigint {
    return this._gameTime
  }

  get clocks(): ReadonlyMap<number, ClockState> {
    return this._clocks
  }

  clock(clockId: number): ClockState | undefined {
    return this._clocks.get(clockId)
  }

  get ticking(): TickingState {
    return this._ticking
  }

  get simulationDistance(): number {
    return this._simulationDistance
  }

  get chunkCacheCenter(): ChunkCacheCenter {
    return this._chunkCacheCenter
  }

  get chunkCacheRadius(): number {
    return this._chunkCacheRadius
  }

  applyGameEvent(packet: { reason: number; value: number }): void {
    switch (packet.reason) {
      case GameEventReason.startRaining:
        this._rainLevel = 1
        break
      case GameEventReason.stopRaining:
        this._rainLevel = 0
        break
      case GameEventReason.rainLevelChange:
        this._rainLevel = packet.value
        break
      case GameEventReason.thunderLevelChange:
        this._thunderLevel = packet.value
        break
    }
  }

  applyTime(packet: TimeUpdate): void {
    this._gameTime = packet.gameTime
    for (const clock of packet.clocks) {
      this._clocks.set(clock.clockId, { time: clock.time, partialTick: clock.partialTick, rate: clock.rate })
    }
  }

  applyTickingState(packet: TickingState): void {
    this._ticking = { tickRate: packet.tickRate, frozen: packet.frozen }
  }

  applySimulationDistance(packet: { distance: number }): void {
    this._simulationDistance = packet.distance
  }

  applyChunkCacheCenter(packet: ChunkCacheCenter): void {
    this._chunkCacheCenter = { x: packet.x, z: packet.z }
  }

  applyChunkCacheRadius(packet: { radius: number }): void {
    this._chunkCacheRadius = packet.radius
  }

  reset(): void {
    this._rainLevel = 0
    this._thunderLevel = 0
    this._gameTime = 0n
    this._clocks.clear()
    this._ticking = { tickRate: 20, frozen: false }
    this._simulationDistance = 0
    this._chunkCacheCenter = { x: 0, z: 0 }
    this._chunkCacheRadius = 0
  }
}
