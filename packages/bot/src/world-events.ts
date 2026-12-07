import type { Vec3 } from "@dripleaf/protocol"
import type {
  PlayClientboundBlockEventPacket,
  PlayClientboundExplodePacket,
  PlayClientboundLevelEventPacket,
  PlayClientboundLevelParticlesPacket,
  PlayClientboundSoundEntityPacket,
  PlayClientboundSoundPacket,
  PlayClientboundStopSoundPacket,
  PlayClientboundTickingStatePacket,
  PlayClientboundTickingStepPacket,
} from "@dripleaf/protocol"

export type SoundPacket = PlayClientboundSoundPacket["data"]
export type SoundEntityPacket = PlayClientboundSoundEntityPacket["data"]
export type StopSoundPacket = PlayClientboundStopSoundPacket["data"]
export type ParticlesPacket = PlayClientboundLevelParticlesPacket["data"]
export type ExplodePacket = PlayClientboundExplodePacket["data"]
export type BlockEventPacket = PlayClientboundBlockEventPacket["data"]
export type LevelEventPacket = PlayClientboundLevelEventPacket["data"]
export type TickingStatePacket = PlayClientboundTickingStatePacket["data"]
export type TickingStepPacket = PlayClientboundTickingStepPacket["data"]

export interface WorldTickingState {
  tickRate: number
  frozen: boolean
}

export const SOUND_SOURCES = [
  "master",
  "music",
  "records",
  "weather",
  "blocks",
  "hostile",
  "neutral",
  "players",
  "ambient",
  "voice",
  "ui",
] as const

export interface SoundEvent {
  sound: SoundPacket["sound"]
  source: number
  sourceName: string | null
  name: string | null

  position: Vec3 | null
  entityId: number | null
  volume: number
  pitch: number
  seed: bigint
  at: number
}

export interface StopSoundEvent extends StopSoundPacket {
  at: number
}

export type ParticlesEvent = ParticlesPacket & { at: number }
export type ExplosionEvent = ExplodePacket & { at: number }
export type BlockEvent = BlockEventPacket & { at: number }
export type LevelEvent = LevelEventPacket & { at: number }

export interface TickingStep extends TickingStepPacket {
  total: number
  at: number
}

export class WorldEvents {
  private readonly _sounds: SoundEvent[] = []
  private readonly _particles: ParticlesEvent[] = []
  private readonly _explosions: ExplosionEvent[] = []
  private readonly _blockEvents: BlockEvent[] = []
  private readonly _levelEvents: LevelEvent[] = []
  private readonly _soundStops: StopSoundEvent[] = []
  private _ticking: WorldTickingState = { tickRate: 20, frozen: false }
  private _tickingSteps = 0
  private _lastTickingStep: TickingStep | undefined
  private readonly historyLimit: number

  private readonly _activeSounds: SoundEvent[] = []
  private readonly resolveSoundName?: (sound: SoundPacket["sound"]) => string | null

  constructor(historyLimit = 64, resolveSoundName?: (sound: SoundPacket["sound"]) => string | null) {
    this.historyLimit = Number.isFinite(historyLimit) ? Math.max(0, Math.floor(historyLimit)) : 64
    this.resolveSoundName = resolveSoundName
  }

  get activeSounds(): readonly SoundEvent[] {
    return [...this._activeSounds]
  }

  private soundName(sound: SoundPacket["sound"]): string | null {
    // holder id 0 carries the name inline; nonzero ids are registry indexes
    if (sound.id === 0) return sound.soundId || null
    return this.resolveSoundName?.(sound) ?? null
  }

  private trackSound(entry: SoundEvent): void {
    this.push(this._sounds, entry)
    this.push(this._activeSounds, entry)
  }

  get lastSound(): SoundEvent | undefined {
    return this._sounds.at(-1)
  }

  get recentSounds(): readonly SoundEvent[] {
    return [...this._sounds]
  }

  get lastStopSound(): StopSoundEvent | undefined {
    return this._soundStops.at(-1)
  }

  get soundStops(): readonly StopSoundEvent[] {
    return [...this._soundStops]
  }

  get particles(): readonly ParticlesEvent[] {
    return [...this._particles]
  }

  get lastParticles(): ParticlesEvent | undefined {
    return this._particles.at(-1)
  }

  get explosions(): readonly ExplosionEvent[] {
    return [...this._explosions]
  }

  get lastExplosion(): ExplosionEvent | undefined {
    return this._explosions.at(-1)
  }

  get blockEvents(): readonly BlockEvent[] {
    return [...this._blockEvents]
  }

  get lastBlockEvent(): BlockEvent | undefined {
    return this._blockEvents.at(-1)
  }

  get levelEvents(): readonly LevelEvent[] {
    return [...this._levelEvents]
  }

  get lastLevelEvent(): LevelEvent | undefined {
    return this._levelEvents.at(-1)
  }

  get ticking(): WorldTickingState {
    return this._ticking
  }

  get tickingSteps(): number {
    return this._tickingSteps
  }

  get lastTickingStep(): TickingStep | undefined {
    return this._lastTickingStep
  }

  sound(packet: SoundPacket): void {
    this.trackSound({
      sound: packet.sound,
      source: packet.source,
      sourceName: SOUND_SOURCES[packet.source] ?? null,
      name: this.soundName(packet.sound),
      position: { x: packet.x / 8, y: packet.y / 8, z: packet.z / 8 },
      entityId: null,
      volume: packet.volume,
      pitch: packet.pitch,
      seed: packet.seed,
      at: Date.now(),
    })
  }

  soundEntity(packet: SoundEntityPacket): void {
    this.trackSound({
      sound: packet.sound,
      source: packet.source,
      sourceName: SOUND_SOURCES[packet.source] ?? null,
      name: this.soundName(packet.sound),
      position: null,
      entityId: packet.entityId,
      volume: packet.volume,
      pitch: packet.pitch,
      seed: packet.seed,
      at: Date.now(),
    })
  }

  stopSound(packet: StopSoundPacket): void {
    this.push(this._soundStops, { ...packet, at: Date.now() })
    for (let i = this._activeSounds.length - 1; i >= 0; i--) {
      const entry = this._activeSounds[i]!
      const nameMatches = packet.name === null || entry.name === packet.name
      const sourceMatches = packet.source === null || entry.source === packet.source
      if (nameMatches && sourceMatches) this._activeSounds.splice(i, 1)
    }
  }

  levelParticles(packet: ParticlesPacket): void {
    this.push(this._particles, { ...packet, at: Date.now() })
  }

  explode(packet: ExplodePacket): void {
    this.push(this._explosions, { ...packet, at: Date.now() })
  }

  blockEvent(packet: BlockEventPacket): void {
    this.push(this._blockEvents, { ...packet, at: Date.now() })
  }

  levelEvent(packet: LevelEventPacket): void {
    this.push(this._levelEvents, { ...packet, at: Date.now() })
  }

  applyTickingState(packet: TickingStatePacket): void {
    this._ticking = { tickRate: packet.tickRate, frozen: packet.frozen }
  }

  applyTickingStep(packet: TickingStepPacket): void {
    this._tickingSteps += packet.steps
    this._lastTickingStep = { ...packet, total: this._tickingSteps, at: Date.now() }
  }

  reset(): void {
    this._sounds.length = 0
    this._activeSounds.length = 0
    this._particles.length = 0
    this._explosions.length = 0
    this._blockEvents.length = 0
    this._levelEvents.length = 0
    this._soundStops.length = 0
    this._ticking = { tickRate: 20, frozen: false }
    this._tickingSteps = 0
    this._lastTickingStep = undefined
  }

  private push<T>(list: T[], value: T): void {
    list.push(value)
    if (list.length > this.historyLimit) list.shift()
  }
}
