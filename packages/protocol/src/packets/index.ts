export * from "./registry"
import type { Reader } from "@dripleaf/codec"
import type { Direction, SendablePacket, State } from "../packet-payloads"

export {
  PROTOCOL_VERSION,
  MINECRAFT_VERSION,
  Property,
  KnownPack,
  SpawnInfo,
  PlayLogin,
  PositionUpdate,
  Heightmap,
  EntityMove,
  TimeUpdate,
  ChunkData,
  UpdateLight,
  SectionBlockUpdate,
  ChatTypeDecorationData,
  InlineChatType,
  ChatTypeHolder,
  PlayerChat,
  readSlot,
  writeSlot,
} from "../packet-payloads"
export type { State, Direction, SendablePacket, GameMode, BrigadierParser, PacketCommandNode } from "../packet-payloads"

export interface PacketShape<D = unknown> {
  readonly id: number
  readonly state: State
  readonly direction: Direction
  readonly name: string
  read(reader: Reader): { data: D }
}

export interface PacketClass<D = unknown, TDirection extends Direction = Direction> extends PacketShape<D> {
  readonly direction: TDirection
  new (data: D): SendablePacket<TDirection>
}

export type PacketDataOf<C> = C extends { read(reader: Reader): { data: infer D } } ? D : never
export { Packet } from "./packet"
