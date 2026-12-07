import { Reader, type Vec3 } from "@dripleaf/codec"
import { nbtToPlain, readAnonymousNbt, type NbtValue } from "@dripleaf/nbt"
import { readSlot } from "./packet-payloads"
import { readParticle } from "./particles"

export class MetadataEntry {
  constructor(
    public index: number,
    public type: number,
    public value: unknown,
  ) {}
}

export class UnsupportedMetadataError extends Error {
  constructor(type: number) {
    super(`metadata type ${type} is not decoded yet`)
    this.name = "UnsupportedMetadataError"
  }
}

export class ProfileProperty {
  constructor(
    public name: string,
    public value: string,
    public signature: string | null,
  ) {}
}

export class ProfileSkinPatch {
  constructor(
    public body: string | null,
    public cape: string | null,
    public elytra: string | null,
    public model: "slim" | "wide" | null,
  ) {}
}

export type ResolvableProfile =
  | { kind: "game_profile"; id: string; name: string; properties: ProfileProperty[]; skin: ProfileSkinPatch }
  | { kind: "partial"; id: string | null; name: string | null; properties: ProfileProperty[]; skin: ProfileSkinPatch }

function readProfileProperties(r: Reader): ProfileProperty[] {
  const properties: ProfileProperty[] = []
  const count = r.readVarInt()
  for (let i = 0; i < count; i++) {
    properties.push(
      new ProfileProperty(r.readString(64), r.readString(32767), r.readBool() ? r.readString(1024) : null),
    )
  }
  return properties
}

function readProfileSkinPatch(r: Reader): ProfileSkinPatch {
  return new ProfileSkinPatch(
    r.readBool() ? r.readString() : null,
    r.readBool() ? r.readString() : null,
    r.readBool() ? r.readString() : null,
    r.readBool() ? (r.readBool() ? "slim" : "wide") : null,
  )
}

function readResolvableProfile(r: Reader): ResolvableProfile {
  const profile = r.readBool()
    ? ({
        kind: "game_profile",
        id: r.readUUID(),
        name: r.readString(16),
        properties: readProfileProperties(r),
      } as const)
    : ({
        kind: "partial",
        name: r.readBool() ? r.readString(16) : null,
        id: r.readBool() ? r.readUUID() : null,
        properties: readProfileProperties(r),
      } as const)
  return { ...profile, skin: readProfileSkinPatch(r) }
}

export function readEntityMetadata(reader: Reader): MetadataEntry[] {
  const entries: MetadataEntry[] = []
  while (true) {
    const index = reader.readU8()
    if (index === 0xff) break
    const type = reader.readVarInt()
    entries.push(new MetadataEntry(index, type, readMetadataValue(reader, type)))
  }
  return entries
}

export function readMetadataValue(r: Reader, type: number): unknown {
  switch (type) {
    case 0:
      return r.readI8()
    case 1:
      return r.readVarIntSigned()
    case 2:
      return r.readVarLongSigned()
    case 3:
      return r.readF32()
    case 4:
      return r.readString(32767)
    case 5:
      return nbtToPlain(readAnonymousNbt(r))
    case 6:
      return r.readBool() ? nbtToPlain(readAnonymousNbt(r)) : null
    case 7:
      return readSlot(r)
    case 8:
      return r.readBool()
    case 9:
      return { x: r.readF32(), y: r.readF32(), z: r.readF32() }
    case 10:
      return r.readPosition()
    case 11:
      return r.readBool() ? r.readPosition() : null
    case 12:
      return r.readVarInt()
    case 13:
      return r.readBool() ? r.readUUID() : null
    case 14:
      return r.readVarInt()
    case 15: {
      const state = r.readVarInt()
      return state === 0 ? null : state
    }
    case 16:
      return readParticle(r)
    case 17: {
      const count = r.readVarInt()
      const particles: unknown[] = []
      for (let i = 0; i < count; i++) particles.push(readParticle(r))
      return particles
    }
    case 18:
      return { kind: r.readVarInt(), profession: r.readVarInt(), level: r.readVarInt() }
    case 19: {
      const value = r.readVarInt()
      return value === 0 ? null : value - 1
    }
    case 20:
    case 21:
    case 22:
    case 23:
    case 24:
    case 25:
    case 26:
    case 27:
    case 28:
    case 29:
    case 30:
    case 31:
    case 32:
    case 34:
    case 35:
    case 36:
    case 37:
    case 38:
    case 42:
    case 43:
      return r.readVarInt()
    case 33:
      return r.readBool() ? { dimension: r.readString(), position: r.readPosition() } : null
    case 39:
      return { x: r.readF32(), y: r.readF32(), z: r.readF32() }
    case 40:
      return { x: r.readF32(), y: r.readF32(), z: r.readF32(), w: r.readF32() }
    case 41:
      return readResolvableProfile(r)
    default:
      throw new UnsupportedMetadataError(type)
  }
}

export type { NbtValue, Vec3 }
