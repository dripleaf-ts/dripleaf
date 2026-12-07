import {
  Reader,
  Vec3,
  Writer,
  empty,
  noop,
  readArray,
  readByteArrays,
  readLongArray,
  writeArray,
  writeByteArrays,
  writeLongArray,
} from "@dripleaf/codec"

import { chatToPlain, toChatComponent, type ChatComponent } from "@dripleaf/chat"

import { readChat, writeChat } from "./chat-codec"
import { readParticle, writeParticle, type Particle } from "./particles"

import { NbtTag, nbtToPlain, readAnonymousNbt, readOptionalNbt, writeAnonymousNbt, type NbtValue } from "@dripleaf/nbt"

import {
  readDataComponentPatch,
  readItemStack,
  writeDataComponentPatch,
  writeItemStack,
  type ItemStack,
} from "@dripleaf/components"

import { hashedStack, type HashedStack, type StackLike } from "@dripleaf/components"

const PROTOCOL_VERSION = 777

const MINECRAFT_VERSION = "26.3"

type State = "handshaking" | "status" | "login" | "configuration" | "play"

type Direction = "toServer" | "toClient"

interface SendablePacket<D extends Direction = Direction> {
  readonly name: string
  readonly state: State
  readonly direction: D
  readonly id: number
  readonly data?: unknown
  write(writer: Writer): void
}

class Property {
  constructor(
    public name: string,
    public value: string,
    public signature?: string,
  ) {}
}

class KnownPack {
  constructor(
    public namespace: string,
    public id: string,
    public version: string,
  ) {}
}

type GameMode = "survival" | "creative" | "adventure" | "spectator"

const gameModes: GameMode[] = ["survival", "creative", "adventure", "spectator"]

const gameMode = (id: number): GameMode => gameModes[id] ?? "survival"

class SpawnInfo {
  constructor(
    public dimension: number,
    public name: string,
    public hashedSeed: bigint,
    public gamemode: GameMode,
    public previousGamemode: GameMode | null,
    public isDebug: boolean,
    public isFlat: boolean,
    public death: { dimensionName: string; location: Vec3 } | null,
    public portalCooldown: number,
    public seaLevel: number,
  ) {}
}

class PlayLogin {
  constructor(
    public entityId: number,
    public isHardcore: boolean,
    public worldNames: string[],
    public maxPlayers: number,
    public viewDistance: number,
    public simulationDistance: number,
    public reducedDebugInfo: boolean,
    public enableRespawnScreen: boolean,
    public doLimitedCrafting: boolean,
    public worldState: SpawnInfo,
    public onlineMode: boolean,
    public enforcesSecureChat: boolean,
  ) {}
}

class PositionUpdate {
  constructor(
    public teleportId: number,
    public x: number,
    public y: number,
    public z: number,
    public dx: number,
    public dy: number,
    public dz: number,
    public yaw: number,
    public pitch: number,
    public flags: number,
  ) {}
}

class Heightmap {
  constructor(
    public kind: number,
    public data: bigint[],
  ) {}
}

class EntityMove {
  constructor(
    public entityId: number,
    public dx: number,
    public dy: number,
    public dz: number,
    public yaw: number | undefined,
    public pitch: number | undefined,
    public onGround: boolean,
    public steps: { ticks: number; dx: number; dy: number; dz: number }[] = [],
  ) {}
}

class TimeUpdate {
  constructor(
    public gameTime: bigint,
    public clocks: { clockId: number; time: bigint; partialTick: number; rate: number }[],
  ) {}
}

class ChunkData {
  constructor(
    public x: number,
    public z: number,
    public heightmaps: Heightmap[],
    public data: Uint8Array,
    public blockEntities: { x: number; y: number; z: number; type: number; nbt: NbtValue | null }[],
    public skyLightMask: Uint8Array,
    public blockLightMask: Uint8Array,
    public emptySkyLightMask: Uint8Array,
    public emptyBlockLightMask: Uint8Array,
    public skyLight: Uint8Array[],
    public blockLight: Uint8Array[],
  ) {}
}

class UpdateLight {
  constructor(
    public x: number,
    public z: number,
    public skyLightMask: Uint8Array,
    public blockLightMask: Uint8Array,
    public emptySkyLightMask: Uint8Array,
    public emptyBlockLightMask: Uint8Array,
    public skyLight: Uint8Array[],
    public blockLight: Uint8Array[],
  ) {}
}

class SectionBlockUpdate {
  constructor(
    public sectionX: number,
    public sectionY: number,
    public sectionZ: number,
    public blocks: { stateId: number; x: number; y: number; z: number }[],
  ) {}
}

class ChatTypeDecorationData {
  constructor(
    public translationKey: string,
    public parameters: number[],
    public style: NbtValue | null,
  ) {}
}

class InlineChatType {
  constructor(
    public chat: ChatTypeDecorationData,
    public narration: ChatTypeDecorationData,
  ) {}
}

class ChatTypeHolder {
  constructor(
    public id: number,
    public inline: InlineChatType | null,
  ) {}
}

class PlayerChat {
  constructor(
    public globalIndex: number,
    public senderUuid: string,
    public index: number,
    public signature: Uint8Array | null,
    public plainMessage: string,
    public timestamp: bigint,
    public salt: bigint,
    public chatType: ChatTypeHolder,
    public networkName: ChatComponent,
    public unsignedContent: ChatComponent | null,
    public previous?: { id: number; signature: Uint8Array | null }[],
    public filterType?: number,
    public filterMask?: Uint8Array,
    public targetName?: ChatComponent | null,
  ) {}
}

function readSlot(reader: Reader): ItemStack | null {
  return readItemStack(reader)
}

function writeSlot(writer: Writer, item: ItemStack | null): void {
  writeItemStack(writer, item)
}

function readSpawnInfo(reader: Reader): SpawnInfo {
  const dimension = reader.readVarInt()
  const name = reader.readString()
  const hashedSeed = reader.readI64()
  const gamemode = gameMode(reader.readVarInt())
  const previousRaw = reader.readVarInt()
  const previousGamemode = previousRaw === 0 ? null : gameMode(previousRaw - 1)
  const isDebug = reader.readBool()
  const isFlat = reader.readBool()
  const death = reader.readBool() ? { dimensionName: reader.readString(), location: reader.readPosition() } : null
  const portalCooldown = reader.readVarInt()
  const seaLevel = reader.readVarInt()
  return new SpawnInfo(
    dimension,
    name,
    hashedSeed,
    gamemode,
    previousGamemode,
    isDebug,
    isFlat,
    death,
    portalCooldown,
    seaLevel,
  )
}

function writeSpawnInfo(writer: Writer, value: SpawnInfo): void {
  writer.writeVarInt(value.dimension).writeString(value.name).writeI64(value.hashedSeed)
  writer
    .writeVarInt(gameModes.indexOf(value.gamemode))
    .writeVarInt(value.previousGamemode === null ? 0 : gameModes.indexOf(value.previousGamemode) + 1)
  writer.writeBool(value.isDebug).writeBool(value.isFlat)
  writer.writeBool(!!value.death)
  if (value.death) writer.writeString(value.death.dimensionName).writePosition(value.death.location)
  writer.writeVarInt(value.portalCooldown).writeVarInt(value.seaLevel)
}

function readChatDecorationData(reader: Reader): ChatTypeDecorationData {
  const translationKey = reader.readString()
  const parameters = readArray(reader, (r) => r.readVarInt())
  const style = readAnonymousNbt(reader)
  return new ChatTypeDecorationData(translationKey, parameters, style)
}

function readChatTypes(reader: Reader): InlineChatType {
  return new InlineChatType(readChatDecorationData(reader), readChatDecorationData(reader))
}

function writeChatDecorationData(writer: Writer, value: ChatTypeDecorationData): void {
  writer.writeString(value.translationKey)
  writeArray(writer, value.parameters, (w, parameter) => w.writeVarInt(parameter))
  writeAnonymousNbt(writer, value.style ?? { type: "compound", value: {} })
}

function writeChatTypes(writer: Writer, value: InlineChatType): void {
  writeChatDecorationData(writer, value.chat)
  writeChatDecorationData(writer, value.narration)
}

function readChatTypeHolder(reader: Reader): ChatTypeHolder {
  const id = reader.readVarInt()
  return new ChatTypeHolder(id, id === 0 ? readChatTypes(reader) : null)
}

function writeChatTypeHolder(writer: Writer, value: ChatTypeHolder): void {
  writer.writeVarInt(value.id)
  if (value.id === 0) {
    writeChatTypes(
      writer,
      value.inline ?? {
        chat: { translationKey: "", parameters: [], style: null },
        narration: { translationKey: "", parameters: [], style: null },
      },
    )
  }
}

type SoundEventHolder = number | { location: string; fixedRange: number | null }

function readSoundEventHolder(r: Reader): SoundEventHolder {
  const raw = r.readVarInt()
  if (raw !== 0) return raw - 1
  return { location: r.readString(), fixedRange: r.readBool() ? r.readF32() : null }
}

function writeSoundEventHolder(w: Writer, value: SoundEventHolder): void {
  if (typeof value === "number") {
    w.writeVarInt(value + 1)
    return
  }
  w.writeVarInt(0).writeString(value.location)
  w.writeBool(value.fixedRange !== null)
  if (value.fixedRange !== null) w.writeF32(value.fixedRange)
}

interface DebugNode {
  x: number
  y: number
  z: number
  walkedDistance: number
  costMalus: number
  closed: boolean
  kind: number
  f: number
}

interface DebugPath {
  reached: boolean
  nextNodeIndex: number
  target: Vec3
  nodes: DebugNode[]
  openSet: DebugNode[]
  closedSet: DebugNode[]
  targetNodes: DebugNode[]
}

interface DebugStructureInfo {
  boundingBox: { min: Vec3; max: Vec3 }
  pieces: { boundingBox: { min: Vec3; max: Vec3 }; isStart: boolean }[]
}

function readDebugNode(r: Reader): DebugNode {
  return {
    x: r.readI32(),
    y: r.readI32(),
    z: r.readI32(),
    walkedDistance: r.readF32(),
    costMalus: r.readF32(),
    closed: r.readBool(),
    kind: r.readVarInt(),
    f: r.readF32(),
  }
}

function writeDebugNode(w: Writer, value: DebugNode): void {
  w.writeI32(value.x).writeI32(value.y).writeI32(value.z)
  w.writeF32(value.walkedDistance).writeF32(value.costMalus)
  w.writeBool(value.closed).writeVarInt(value.kind).writeF32(value.f)
}

function readDebugPath(r: Reader): DebugPath {
  return {
    reached: r.readBool(),
    nextNodeIndex: r.readI32(),
    target: r.readPosition(),
    nodes: readArray(r, readDebugNode),
    openSet: readArray(r, readDebugNode),
    closedSet: readArray(r, readDebugNode),
    targetNodes: readArray(r, readDebugNode),
  }
}

function writeDebugPath(w: Writer, value: DebugPath): void {
  w.writeBool(value.reached).writeI32(value.nextNodeIndex).writePosition(value.target)
  writeArray(w, value.nodes, writeDebugNode)
  writeArray(w, value.openSet, writeDebugNode)
  writeArray(w, value.closedSet, writeDebugNode)
  writeArray(w, value.targetNodes, writeDebugNode)
}

function readBoundingBox(r: Reader): { min: Vec3; max: Vec3 } {
  return { min: r.readPosition(), max: r.readPosition() }
}

function writeBoundingBox(w: Writer, value: { min: Vec3; max: Vec3 }): void {
  w.writePosition(value.min).writePosition(value.max)
}

function readDebugValue(r: Reader, subscription: number): unknown {
  switch (subscription) {
    case 0:
    case 10:
      return {}
    case 1:
      return {
        hivePos: r.readBool() ? r.readPosition() : null,
        flowerPos: r.readBool() ? r.readPosition() : null,
        travelTicks: r.readVarInt(),
        blacklistedHives: readArray(r, (rr) => rr.readPosition()),
      }
    case 2:
      return {
        name: r.readString(),
        profession: r.readString(),
        xp: r.readI32(),
        health: r.readF32(),
        maxHealth: r.readF32(),
        inventory: r.readString(),
        wantsGolem: r.readBool(),
        angerLevel: r.readI32(),
        activities: readArray(r, (rr) => rr.readString()),
        behaviors: readArray(r, (rr) => rr.readString()),
        memories: readArray(r, (rr) => rr.readString()),
        gossips: readArray(r, (rr) => rr.readString()),
        pois: readArray(r, (rr) => rr.readPosition()),
        potentialPois: readArray(r, (rr) => rr.readPosition()),
      }
    case 3:
      return {
        attackTarget: r.readBool() ? r.readVarInt() : null,
        jumpTarget: r.readBool() ? r.readPosition() : null,
      }
    case 4:
      return {
        goals: readArray(r, (rr) => ({
          priority: rr.readVarInt(),
          isRunning: rr.readBool(),
          name: rr.readString(255),
        })),
      }
    case 5:
      return { path: readDebugPath(r), maxNodeDistance: r.readF32() }
    case 6:
      return { intersection: r.readVarInt() }
    case 7:
      return {
        type: r.readVarInt(),
        occupantCount: r.readVarInt(),
        honeyLevel: r.readVarInt(),
        sedated: r.readBool(),
      }
    case 8:
      return { pos: r.readPosition(), poiType: r.readVarInt() - 1, freeTicketCount: r.readVarInt() }
    case 9:
      return { orientation: r.readVarInt() }
    case 11:
      return readArray(r, (rr) => rr.readPosition())
    case 12:
      return readArray(r, (rr) => ({
        boundingBox: readBoundingBox(rr),
        pieces: readArray(rr, (rrr) => ({ boundingBox: readBoundingBox(rrr), isStart: rrr.readBool() })),
      }))
    case 13:
      return { listenerRadius: r.readVarInt() }
    case 14:
      return r.readPosition()
    case 15:
      return {
        event: r.readVarInt() - 1,
        pos: { x: r.readF64(), y: r.readF64(), z: r.readF64() },
      }
    default:
      throw new Error(`unknown debug subscription ${subscription}`)
  }
}

function writeDebugValue(w: Writer, subscription: number, value: unknown): void {
  switch (subscription) {
    case 0:
    case 10:
      return
    case 1: {
      const info = value as {
        hivePos: Vec3 | null
        flowerPos: Vec3 | null
        travelTicks: number
        blacklistedHives: Vec3[]
      }
      w.writeBool(info.hivePos !== null)
      if (info.hivePos) w.writePosition(info.hivePos)
      w.writeBool(info.flowerPos !== null)
      if (info.flowerPos) w.writePosition(info.flowerPos)
      w.writeVarInt(info.travelTicks)
      writeArray(w, info.blacklistedHives, (ww, pos) => ww.writePosition(pos))
      return
    }
    case 2: {
      const info = value as {
        name: string
        profession: string
        xp: number
        health: number
        maxHealth: number
        inventory: string
        wantsGolem: boolean
        angerLevel: number
        activities: string[]
        behaviors: string[]
        memories: string[]
        gossips: string[]
        pois: Vec3[]
        potentialPois: Vec3[]
      }
      w.writeString(info.name).writeString(info.profession).writeI32(info.xp)
      w.writeF32(info.health).writeF32(info.maxHealth).writeString(info.inventory)
      w.writeBool(info.wantsGolem).writeI32(info.angerLevel)
      for (const list of [info.activities, info.behaviors, info.memories, info.gossips]) {
        writeArray(w, list, (ww, entry) => ww.writeString(entry))
      }
      for (const list of [info.pois, info.potentialPois]) {
        writeArray(w, list, (ww, pos) => ww.writePosition(pos))
      }
      return
    }
    case 3: {
      const info = value as { attackTarget: number | null; jumpTarget: Vec3 | null }
      w.writeBool(info.attackTarget !== null)
      if (info.attackTarget !== null) w.writeVarInt(info.attackTarget)
      w.writeBool(info.jumpTarget !== null)
      if (info.jumpTarget) w.writePosition(info.jumpTarget)
      return
    }
    case 4: {
      const info = value as { goals: { priority: number; isRunning: boolean; name: string }[] }
      writeArray(w, info.goals, (ww, goal) => {
        ww.writeVarInt(goal.priority).writeBool(goal.isRunning).writeString(goal.name)
      })
      return
    }
    case 5: {
      const info = value as { path: DebugPath; maxNodeDistance: number }
      writeDebugPath(w, info.path)
      w.writeF32(info.maxNodeDistance)
      return
    }
    case 6:
      w.writeVarInt((value as { intersection: number }).intersection)
      return
    case 7: {
      const info = value as { type: number; occupantCount: number; honeyLevel: number; sedated: boolean }
      w.writeVarInt(info.type).writeVarInt(info.occupantCount).writeVarInt(info.honeyLevel).writeBool(info.sedated)
      return
    }
    case 8: {
      const info = value as { pos: Vec3; poiType: number; freeTicketCount: number }
      w.writePosition(info.pos)
        .writeVarInt(info.poiType + 1)
        .writeVarInt(info.freeTicketCount)
      return
    }
    case 9:
      w.writeVarInt((value as { orientation: number }).orientation)
      return
    case 11:
      writeArray(w, value as Vec3[], (ww, pos) => ww.writePosition(pos))
      return
    case 12: {
      const infos = value as DebugStructureInfo[]
      writeArray(w, infos, (ww, info) => {
        writeBoundingBox(ww, info.boundingBox)
        writeArray(ww, info.pieces, (www, piece) => {
          writeBoundingBox(www, piece.boundingBox)
          www.writeBool(piece.isStart)
        })
      })
      return
    }
    case 13:
      w.writeVarInt((value as { listenerRadius: number }).listenerRadius)
      return
    case 14:
      w.writePosition(value as Vec3)
      return
    case 15: {
      const info = value as { event: number; pos: Vec3 }
      w.writeVarInt(info.event + 1)
      w.writeF64(info.pos.x).writeF64(info.pos.y).writeF64(info.pos.z)
      return
    }
    default:
      throw new Error(`unknown debug subscription ${subscription}`)
  }
}

function readLpVec3(r: Reader): Vec3 {
  const a = r.readU8()
  if (a === 0) return new Vec3(0, 0, 0)
  const b = r.readU8()
  const c = r.readU32()
  const packed = (BigInt(c) << 16n) | (BigInt(b) << 8n) | BigInt(a)
  let multiplier = BigInt(a & 3)
  if ((a & 4) !== 0) multiplier |= BigInt(r.readVarInt()) << 2n
  const unpack = (value: bigint) => (Math.min(Number(value & 32767n), 32766) * 2) / 32766 - 1
  const scale = Number(multiplier)
  return new Vec3(unpack(packed >> 3n) * scale, unpack(packed >> 18n) * scale, unpack(packed >> 33n) * scale)
}

function writeLpVec3(w: Writer, value: Vec3): void {
  const sanitize = (v: number) => (Number.isNaN(v) ? 0 : Math.max(-1.7179869183e10, Math.min(1.7179869183e10, v)))
  const x = sanitize(value.x)
  const y = sanitize(value.y)
  const z = sanitize(value.z)
  const max = Math.max(Math.abs(x), Math.abs(y), Math.abs(z))
  if (max < 3.051944088384301e-5) {
    w.writeU8(0)
    return
  }
  const divisor = Math.ceil(max)
  const extended = (divisor & 3) !== divisor
  const packedDivisor = BigInt(extended ? (divisor & 3) | 4 : divisor)
  const packValue = (v: number) => BigInt(Math.round((v / divisor / 2 + 0.5) * 32766)) << 3n
  const packed = BigInt(packedDivisor) | packValue(x) | (packValue(y) << 15n) | (packValue(z) << 30n)
  w.writeU8(Number(packed & 0xffn))
  w.writeU8(Number((packed >> 8n) & 0xffn))
  w.writeU32(Number((packed >> 16n) & 0xffffffffn))
  if (extended) w.writeVarInt(Math.floor(divisor / 4))
}

function readHeightmaps(r: Reader): Heightmap[] {
  return readArray(r, (rr) => {
    const kind = rr.readVarInt()
    const data = readLongArray(rr)
    return new Heightmap(kind, data)
  })
}

function writeHeightmaps(w: Writer, value: readonly Heightmap[]): void {
  writeArray(w, value, (ww, hm) => {
    ww.writeVarInt(hm.kind)
    writeLongArray(ww, hm.data)
  })
}

function readMoveEntity(r: Reader, includeLook: boolean): EntityMove {
  const entityId = r.readVarInt()
  const properties = r.readVarInt()
  const onGround = (properties & 1) !== 0
  const stepCount = properties >>> 1
  let dx = 0
  let dy = 0
  let dz = 0
  const steps: { ticks: number; dx: number; dy: number; dz: number }[] = []
  if (stepCount > r.remaining / 7) throw new Error(`invalid entity move step count ${stepCount}`)
  if (stepCount <= 0) {
    dx = r.readI16()
    dy = r.readI16()
    dz = r.readI16()
  } else {
    for (let i = 0; i < stepCount; i++) {
      const ticks = r.readVarInt()
      // steps use the same block units as dx/dy/dz below, not raw wire i16s
      const step = { ticks, dx: r.readI16() / 4096, dy: r.readI16() / 4096, dz: r.readI16() / 4096 }
      steps.push(step)
      dx += step.dx * 4096
      dy += step.dy * 4096
      dz += step.dz * 4096
    }
  }
  let yaw: number | undefined
  let pitch: number | undefined
  if (includeLook) {
    yaw = (r.readI8() * 360) / 256
    pitch = (r.readI8() * 360) / 256
  }
  return new EntityMove(entityId, dx / 4096, dy / 4096, dz / 4096, yaw, pitch, onGround, steps)
}

function writeMoveEntity(w: Writer, value: EntityMove, includeLook: boolean): void {
  w.writeVarInt(value.entityId)
  w.writeVarInt((value.onGround ? 1 : 0) | (value.steps.length << 1))
  if (value.steps.length > 0) {
    for (const step of value.steps) {
      w.writeVarInt(step.ticks)
        .writeI16(Math.round(step.dx * 4096))
        .writeI16(Math.round(step.dy * 4096))
        .writeI16(Math.round(step.dz * 4096))
    }
  } else {
    w.writeI16(Math.round(value.dx * 4096))
      .writeI16(Math.round(value.dy * 4096))
      .writeI16(Math.round(value.dz * 4096))
  }
  if (includeLook)
    w.writeI8(Math.round(((value.yaw ?? 0) * 256) / 360)).writeI8(Math.round(((value.pitch ?? 0) * 256) / 360))
}

function readHashedStack(r: Reader): HashedStack | null {
  if (!r.readBool()) return null
  const kind = r.readVarInt()
  const count = r.readVarInt()
  const added = readArray(r, (rr) => ({ kind: rr.readVarInt(), checksum: rr.readU32() }))
  const removed = readArray(r, (rr) => rr.readVarInt())
  return { kind, count, added, removed }
}

function hashedStackToItem(value: HashedStack | null): ItemStack | null {
  if (!value) return null
  return {
    id: value.kind,
    count: value.count,
    patch: { added: new Map(), removed: new Set(value.removed) },
  }
}

function writeHashedStack(w: Writer, value: HashedStack | null): void {
  w.writeBool(!!value)
  if (!value) return
  w.writeVarInt(value.kind).writeVarInt(value.count)
  writeArray(w, value.added, (ww, c) => ww.writeVarInt(c.kind).writeU32(c.checksum))
  writeArray(w, value.removed, (ww, kind) => ww.writeVarInt(kind))
}

interface NumberFormat {
  kind: number
  style: NbtValue | null
  value: ChatComponent | null
}

function readNumberFormat(r: Reader): NumberFormat {
  const kind = r.readVarInt()
  if (kind === 1) return { kind, style: readOptionalNbt(r), value: null }
  if (kind === 2) return { kind, style: null, value: readChat(r) }
  return { kind, style: null, value: null }
}

function writeNumberFormat(w: Writer, value: NumberFormat): void {
  w.writeVarInt(value.kind)
  if (value.kind === 1) {
    if (value.style) writeAnonymousNbt(w, value.style)
    else w.writeU8(0)
  } else if (value.kind === 2 && value.value) writeChat(w, value.value)
}

interface ItemStackTemplate {
  id: number
  count: number
  patch: import("@dripleaf/components").DataComponentPatch
}

function readStackTemplate(r: Reader): ItemStackTemplate {
  const id = r.readVarInt()
  const count = r.readVarInt()
  return { id, count, patch: readDataComponentPatch(r) }
}

function writeStackTemplate(w: Writer, value: ItemStackTemplate): void {
  w.writeVarInt(value.id).writeVarInt(value.count)
  writeDataComponentPatch(w, value.patch)
}

interface HolderSet {
  named: boolean
  key: string
  values: number[]
}

function readHolderSet(r: Reader): HolderSet {
  const size = r.readVarInt()
  if (size === 0) return { named: true, key: r.readString(), values: [] }
  const values: number[] = []
  for (let i = 0; i < size - 1; i++) values.push(r.readVarInt())
  return { named: false, key: "", values }
}

function writeHolderSet(w: Writer, value: HolderSet): void {
  if (value.named) {
    w.writeVarInt(0).writeString(value.key)
    return
  }
  w.writeVarInt(value.values.length + 1)
  for (const item of value.values) w.writeVarInt(item)
}

interface SlotDisplay {
  kind: number
  value?: SlotDisplay
  values?: SlotDisplay[]
  component?: number
  item?: number
  template?: ItemStackTemplate
  tag?: HolderSet
  dye?: SlotDisplay
  target?: SlotDisplay
  base?: SlotDisplay
  material?: SlotDisplay
  pattern?: number
  input?: SlotDisplay
  remainder?: SlotDisplay
}

function readSlotDisplay(r: Reader): SlotDisplay {
  const kind = r.readVarInt()
  switch (kind) {
    case 2:
      return { kind, value: readSlotDisplay(r) }
    case 3:
      return { kind, value: readSlotDisplay(r), component: r.readVarInt() }
    case 4:
      return { kind, item: r.readVarInt() }
    case 5:
      return { kind, template: readStackTemplate(r) }
    case 6:
      return { kind, tag: readHolderSet(r) }
    case 7:
      return { kind, dye: readSlotDisplay(r), target: readSlotDisplay(r) }
    case 8:
      return { kind, base: readSlotDisplay(r), material: readSlotDisplay(r), pattern: r.readVarInt() }
    case 9:
      return { kind, input: readSlotDisplay(r), remainder: readSlotDisplay(r) }
    case 10: {
      const values = readArray(r, readSlotDisplay)
      return { kind, values }
    }
    default:
      return { kind }
  }
}

function required<T>(value: T | null | undefined, field: string): T {
  if (value === null || value === undefined) throw new Error(`missing required field "${field}"`)
  return value
}

function writeSlotDisplay(w: Writer, v: SlotDisplay): void {
  w.writeVarInt(v.kind)
  switch (v.kind) {
    case 2:
      writeSlotDisplay(w, required(v.value, "slot display value"))
      break
    case 3:
      writeSlotDisplay(w, required(v.value, "slot display value"))
      w.writeVarInt(v.component ?? 0)
      break
    case 4:
      w.writeVarInt(v.item ?? 0)
      break
    case 5:
      writeStackTemplate(w, required(v.template, "slot stack template"))
      break
    case 6:
      writeHolderSet(w, required(v.tag, "slot tag"))
      break
    case 7:
      writeSlotDisplay(w, required(v.dye, "dye display"))
      writeSlotDisplay(w, required(v.target, "dye target display"))
      break
    case 8:
      writeSlotDisplay(w, required(v.base, "smithing base display"))
      writeSlotDisplay(w, required(v.material, "smithing material display"))
      w.writeVarInt(v.pattern ?? 0)
      break
    case 9:
      writeSlotDisplay(w, required(v.input, "smelting input display"))
      writeSlotDisplay(w, required(v.remainder, "smelting remainder display"))
      break
    case 10:
      writeArray(w, v.values ?? [], writeSlotDisplay)
      break
  }
}

interface RecipeDisplay {
  kind: number
  ingredients?: SlotDisplay[]
  result?: SlotDisplay
  station?: SlotDisplay
  width?: number
  height?: number
  ingredient?: SlotDisplay
  fuel?: SlotDisplay
  duration?: number
  experience?: number
  input?: SlotDisplay
  template?: SlotDisplay
  base?: SlotDisplay
  addition?: SlotDisplay
}

const readRecipeDisplay = (r: Reader): RecipeDisplay => {
  const kind = r.readVarInt()
  if (kind === 0) {
    return { kind, ingredients: readArray(r, readSlotDisplay), result: readSlotDisplay(r), station: readSlotDisplay(r) }
  }
  if (kind === 1) {
    const width = r.readVarInt()
    const height = r.readVarInt()
    return {
      kind,
      width,
      height,
      ingredients: readArray(r, readSlotDisplay),
      result: readSlotDisplay(r),
      station: readSlotDisplay(r),
    }
  }
  if (kind === 2) {
    return {
      kind,
      ingredient: readSlotDisplay(r),
      fuel: readSlotDisplay(r),
      result: readSlotDisplay(r),
      station: readSlotDisplay(r),
      duration: r.readVarInt(),
      experience: r.readF32(),
    }
  }
  if (kind === 3) return { kind, input: readSlotDisplay(r), result: readSlotDisplay(r), station: readSlotDisplay(r) }
  if (kind === 4) {
    return {
      kind,
      template: readSlotDisplay(r),
      base: readSlotDisplay(r),
      addition: readSlotDisplay(r),
      result: readSlotDisplay(r),
      station: readSlotDisplay(r),
    }
  }
  return { kind }
}

const writeRecipeDisplay = (w: Writer, v: RecipeDisplay): void => {
  w.writeVarInt(v.kind)
  if (v.kind === 0) {
    writeArray(w, v.ingredients ?? [], writeSlotDisplay)
    writeSlotDisplay(w, required(v.result, "recipe result"))
    writeSlotDisplay(w, required(v.station, "recipe station"))
  } else if (v.kind === 1) {
    w.writeVarInt(v.width ?? 0).writeVarInt(v.height ?? 0)
    writeArray(w, v.ingredients ?? [], writeSlotDisplay)
    writeSlotDisplay(w, required(v.result, "recipe result"))
    writeSlotDisplay(w, required(v.station, "recipe station"))
  } else if (v.kind === 2) {
    writeSlotDisplay(w, required(v.ingredient, "recipe ingredient"))
    writeSlotDisplay(w, required(v.fuel, "recipe fuel"))
    writeSlotDisplay(w, required(v.result, "recipe result"))
    writeSlotDisplay(w, required(v.station, "recipe station"))
    w.writeVarInt(v.duration ?? 0).writeF32(v.experience ?? 0)
  } else if (v.kind === 3) {
    writeSlotDisplay(w, required(v.input, "recipe input"))
    writeSlotDisplay(w, required(v.result, "recipe result"))
    writeSlotDisplay(w, required(v.station, "recipe station"))
  } else if (v.kind === 4) {
    for (const part of [v.template, v.base, v.addition, v.result, v.station])
      writeSlotDisplay(w, required(part, "smithing recipe part"))
  }
}

interface BrigadierParser {
  type: number
  min: number | bigint | null
  max: number | bigint | null
  stringType: number
  single: boolean
  playersOnly: boolean
  allowsMultiple: boolean
  identifier: string
}

function readBrigadierParser(r: Reader): BrigadierParser {
  const type = r.readVarInt()
  const parser: BrigadierParser = {
    type,
    min: null,
    max: null,
    stringType: 0,
    single: false,
    playersOnly: false,
    allowsMultiple: false,
    identifier: "",
  }
  if (type === 1 || type === 2 || type === 3 || type === 4) {
    const flags = r.readU8()
    const read =
      type === 1
        ? () => r.readF32()
        : type === 2
          ? () => r.readF64()
          : type === 3
            ? () => r.readI32()
            : () => r.readI64()
    if (flags & 1) parser.min = read()
    if (flags & 2) parser.max = read()
  } else if (type === 5) parser.stringType = r.readVarInt()
  else if (type === 6) {
    const flags = r.readU8()
    parser.single = (flags & 1) !== 0
    parser.playersOnly = (flags & 2) !== 0
  } else if (type === 31) parser.allowsMultiple = r.readBool()
  else if (type === 43) parser.min = r.readI32()
  else if (type >= 44 && type <= 48) parser.identifier = r.readString()
  return parser
}

function writeBrigadierParser(w: Writer, v: BrigadierParser): void {
  w.writeVarInt(v.type)
  if (v.type >= 1 && v.type <= 4) {
    let flags = 0
    if (v.min !== null) flags |= 1
    if (v.max !== null) flags |= 2
    w.writeU8(flags)
    const write =
      v.type === 1
        ? (x: number | bigint) => w.writeF32(Number(x))
        : v.type === 2
          ? (x: number | bigint) => w.writeF64(Number(x))
          : v.type === 3
            ? (x: number | bigint) => w.writeI32(Number(x))
            : (x: number | bigint) => w.writeI64(BigInt(x))
    if (v.min !== null) write(v.min)
    if (v.max !== null) write(v.max)
  } else if (v.type === 5) w.writeVarInt(v.stringType)
  else if (v.type === 6) w.writeU8((v.single ? 1 : 0) | (v.playersOnly ? 2 : 0))
  else if (v.type === 31) w.writeBool(v.allowsMultiple)
  else if (v.type === 43) w.writeI32(Number(v.min ?? 0))
  else if (v.type >= 44 && v.type <= 48) w.writeString(v.identifier)
}

interface PacketCommandNode {
  flags: number
  executable: boolean
  restricted: boolean
  children: number[]
  redirect: number | null
  type: number
  name: string
  parser: BrigadierParser | null
  suggestions: string | null
}

function readCommandNode(r: Reader): PacketCommandNode {
  const flags = r.readU8()
  const type = flags & 3
  const executable = (flags & 4) !== 0
  const restricted = (flags & 32) !== 0
  const children = readArray(r, (rr) => rr.readVarInt())
  const redirect = (flags & 8) !== 0 ? r.readVarInt() : null
  if (type === 2) {
    const name = r.readString()
    const parser = readBrigadierParser(r)
    const suggestions = (flags & 16) !== 0 ? r.readString() : null
    return { flags, executable, restricted, children, redirect, type, name, parser, suggestions }
  }
  if (type === 1)
    return {
      flags,
      executable,
      restricted,
      children,
      redirect,
      type,
      name: r.readString(),
      parser: null,
      suggestions: null,
    }
  return { flags, executable, restricted, children, redirect, type, name: "", parser: null, suggestions: null }
}

function writeCommandNode(w: Writer, v: PacketCommandNode): void {
  let flags = v.type & 3
  if (v.executable) flags |= 4
  if (v.redirect !== null) flags |= 8
  if (v.suggestions !== null) flags |= 16
  if (v.restricted) flags |= 32
  w.writeU8(flags)
  writeArray(w, v.children, (ww, child) => ww.writeVarInt(child))
  if (v.redirect !== null) w.writeVarInt(v.redirect)
  if (v.type === 1) w.writeString(v.name)
  else if (v.type === 2) {
    if (!v.parser) throw new Error(`command argument node "${v.name}" needs a parser`)
    w.writeString(v.name)
    writeBrigadierParser(w, v.parser)
    if (v.suggestions !== null) w.writeString(v.suggestions)
  }
}

interface SuggestionEntry {
  text: string
  tooltip: ChatComponent | null
}

interface SteeringSound {
  id: number
  soundId: string
  range: number | null
}

const readSoundHolder = (r: Reader): SteeringSound => {
  const id = r.readVarInt()
  if (id === 0) return { id, soundId: r.readString(), range: r.readBool() ? r.readF32() : null }
  return { id, soundId: "", range: null }
}

const writeSoundHolder = (w: Writer, v: SteeringSound): void => {
  w.writeVarInt(v.id)
  if (v.id === 0) {
    w.writeString(v.soundId)
    w.writeBool(v.range !== null)
    if (v.range !== null) w.writeF32(v.range)
  }
}

interface ObjectiveUpdate {
  objectiveName: string
  method: number
  displayName: ChatComponent | null
  renderType: number
  numberFormat: NumberFormat | null
}

interface ScoreUpdate {
  owner: string
  objectiveName: string
  score: number
  display: ChatComponent | null
  numberFormat: NumberFormat | null
}

interface TeamParameters {
  displayName: ChatComponent
  playerPrefix: ChatComponent
  playerSuffix: ChatComponent
  nametagVisibility: number
  collisionRule: number
  color: number | null
  options: number
}

interface TeamUpdate {
  name: string
  method: number
  parameters: TeamParameters | null
  players: string[]
}

const readTeamParameters = (r: Reader): TeamParameters => ({
  displayName: readChat(r),
  playerPrefix: readChat(r),
  playerSuffix: readChat(r),
  nametagVisibility: r.readVarInt(),
  collisionRule: r.readVarInt(),
  color: r.readBool() ? r.readVarInt() : null,
  options: r.readU8(),
})

const writeTeamParameters = (w: Writer, v: TeamParameters): void => {
  writeChat(w, v.displayName)
  writeChat(w, v.playerPrefix)
  writeChat(w, v.playerSuffix)
  w.writeVarInt(v.nametagVisibility).writeVarInt(v.collisionRule)
  w.writeBool(v.color !== null)
  if (v.color !== null) w.writeVarInt(v.color)
  w.writeU8(v.options)
}

interface AdvancementDisplay {
  title: ChatComponent
  description: ChatComponent
  icon: ItemStackTemplate
  frame: number
  showToast: boolean
  hidden: boolean
  background: string | null
}

interface Advancement {
  id: string
  parentId: string | null
  display: AdvancementDisplay | null
  requirements: string[][]
  sendsTelemetryEvent: boolean
  x: number
  y: number
}

interface AdvancementEntry {
  id: string
  criteria: { name: string; date: bigint | null }[]
}

const readAdvancementDisplay = (r: Reader): AdvancementDisplay => {
  const title = readChat(r)
  const description = readChat(r)
  const icon = readStackTemplate(r)
  const frame = r.readVarInt()
  const data = r.readU32()
  return {
    title,
    description,
    icon,
    frame,
    showToast: (data & 2) !== 0,
    hidden: (data & 4) !== 0,
    background: (data & 1) !== 0 ? r.readString() : null,
  }
}

const writeAdvancementDisplay = (w: Writer, v: AdvancementDisplay): void => {
  writeChat(w, v.title)
  writeChat(w, v.description)
  writeStackTemplate(w, v.icon)
  w.writeVarInt(v.frame)
  w.writeU32((v.background !== null ? 1 : 0) | (v.showToast ? 2 : 0) | (v.hidden ? 4 : 0))
  if (v.background !== null) w.writeString(v.background)
}

interface AttributeModifier {
  id: string
  amount: number
  operation: number
}

interface AttributeSnapshot {
  attribute: number
  base: number
  modifiers: AttributeModifier[]
}

interface EquipmentEntry {
  slot: number
  item: ItemStack | null
}

interface TagGroup {
  name: string
  elements: number[]
}

interface TagEntry {
  id: string
  tags: TagGroup[]
}

interface GameRuleEntry {
  key: number
  value: string
}

interface ServerLink {
  kind: number
  text: ChatComponent | null
  known: number
  link: string
}

interface Waypoint {
  operation: number
  identifierKind: number
  identifier: string
  style: string
  color: { r: number; g: number; b: number } | null
  dataKind: number
  x: number
  y: number
  z: number
  chunkX: number
  chunkZ: number
  angle: number
}

interface DialogHolder {
  id: number
  tag: NbtValue | null
}

const readDialogHolder = (r: Reader): DialogHolder => {
  const id = r.readVarInt()
  return { id, tag: id === 0 ? readAnonymousNbt(r) : null }
}

const writeDialogHolder = (w: Writer, v: DialogHolder): void => {
  w.writeVarInt(v.id)
  if (v.id === 0 && v.tag) writeAnonymousNbt(w, v.tag)
}

interface ChatDecoration {
  translationKey: string
  parameters: number[]
  style: NbtValue
}

const readChatDecoration = (r: Reader): ChatDecoration => ({
  translationKey: r.readString(),
  parameters: readArray(r, (rr) => rr.readVarInt()),
  style: readAnonymousNbt(r),
})

const writeChatDecoration = (w: Writer, v: ChatDecoration): void => {
  w.writeString(v.translationKey)
  writeArray(w, v.parameters, (ww, parameter) => ww.writeVarInt(parameter))
  writeAnonymousNbt(w, v.style)
}

export {
  ChatTypeDecorationData,
  ChatTypeHolder,
  ChunkData,
  EntityMove,
  Heightmap,
  InlineChatType,
  KnownPack,
  MINECRAFT_VERSION,
  NbtTag,
  PROTOCOL_VERSION,
  PlayLogin,
  PlayerChat,
  PositionUpdate,
  Property,
  Reader,
  SectionBlockUpdate,
  SpawnInfo,
  TimeUpdate,
  UpdateLight,
  Vec3,
  Writer,
  chatToPlain,
  empty,
  gameMode,
  gameModes,
  hashedStack,
  hashedStackToItem,
  nbtToPlain,
  noop,
  readAdvancementDisplay,
  readAnonymousNbt,
  readArray,
  readBoundingBox,
  readBrigadierParser,
  readByteArrays,
  readChat,
  readChatDecoration,
  readChatDecorationData,
  readChatTypeHolder,
  readChatTypes,
  readCommandNode,
  readDataComponentPatch,
  readDebugNode,
  readDebugPath,
  readDebugValue,
  readDialogHolder,
  readHashedStack,
  readHeightmaps,
  readHolderSet,
  readItemStack,
  readLongArray,
  readLpVec3,
  readMoveEntity,
  readNumberFormat,
  readOptionalNbt,
  readParticle,
  readRecipeDisplay,
  readSlot,
  readSlotDisplay,
  readSoundEventHolder,
  readSoundHolder,
  readSpawnInfo,
  readStackTemplate,
  readTeamParameters,
  toChatComponent,
  writeAdvancementDisplay,
  writeAnonymousNbt,
  writeArray,
  writeBoundingBox,
  writeBrigadierParser,
  writeByteArrays,
  writeChat,
  writeChatDecoration,
  writeChatDecorationData,
  writeChatTypeHolder,
  writeChatTypes,
  writeCommandNode,
  writeDataComponentPatch,
  writeDebugNode,
  writeDebugPath,
  writeDebugValue,
  writeDialogHolder,
  writeHashedStack,
  writeHeightmaps,
  writeHolderSet,
  writeItemStack,
  writeLongArray,
  writeLpVec3,
  writeMoveEntity,
  writeNumberFormat,
  writeParticle,
  writeRecipeDisplay,
  writeSlot,
  writeSlotDisplay,
  writeSoundEventHolder,
  writeSoundHolder,
  writeSpawnInfo,
  writeStackTemplate,
  writeTeamParameters,
}
export type {
  Advancement,
  AdvancementDisplay,
  AdvancementEntry,
  AttributeModifier,
  AttributeSnapshot,
  BrigadierParser,
  ChatComponent,
  ChatDecoration,
  DebugNode,
  DebugPath,
  DebugStructureInfo,
  DialogHolder,
  Direction,
  EquipmentEntry,
  GameMode,
  GameRuleEntry,
  HashedStack,
  HolderSet,
  ItemStack,
  ItemStackTemplate,
  NbtValue,
  NumberFormat,
  ObjectiveUpdate,
  PacketCommandNode,
  Particle,
  RecipeDisplay,
  ScoreUpdate,
  SendablePacket,
  ServerLink,
  SlotDisplay,
  SoundEventHolder,
  StackLike,
  State,
  SteeringSound,
  SuggestionEntry,
  TagEntry,
  TagGroup,
  TeamParameters,
  TeamUpdate,
  Waypoint,
}
