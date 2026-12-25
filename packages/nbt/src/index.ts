import { ProtocolError, Reader, Writer } from "@dripleaf/codec"

function readNbtString(reader: Reader): string {
  const bytes = reader.readBytes(reader.readU16())
  let value = ""
  for (let offset = 0; offset < bytes.length; ) {
    const first = bytes[offset++]
    if (first < 0x80) {
      value += String.fromCharCode(first)
      continue
    }
    const width = first >= 0xc0 && first < 0xe0 ? 2 : first >= 0xe0 && first < 0xf0 ? 3 : 0
    if (!width || offset + width - 1 > bytes.length) throw new ProtocolError("invalid modified UTF-8 in NBT string")
    let code = first & (width === 2 ? 0x1f : 0x0f)
    for (let index = 1; index < width; index++) {
      const continuation = bytes[offset++]
      if ((continuation & 0xc0) !== 0x80) throw new ProtocolError("invalid modified UTF-8 in NBT string")
      code = (code << 6) | (continuation & 0x3f)
    }
    value += String.fromCharCode(code)
  }
  return value
}

function writeNbtString(writer: Writer, value: string): void {
  let length = 0
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)
    if (code > 0 && code < 0x80) length += 1
    else if (code < 0x800) length += 2
    else length += 3
  }
  if (length > 0xffff) throw new ProtocolError(`NBT string exceeds 65535 bytes: ${length}`)
  writer.writeU16(length)
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)
    if (code > 0 && code < 0x80) writer.writeU8(code)
    else if (code < 0x800) writer.writeU8(0xc0 | (code >> 6)).writeU8(0x80 | (code & 0x3f))
    else
      writer
        .writeU8(0xe0 | (code >> 12))
        .writeU8(0x80 | ((code >> 6) & 0x3f))
        .writeU8(0x80 | (code & 0x3f))
  }
}

export const NbtTag = {
  end: 0,
  byte: 1,
  short: 2,
  int: 3,
  long: 4,
  float: 5,
  double: 6,
  byteArray: 7,
  string: 8,
  list: 9,
  compound: 10,
  intArray: 11,
  longArray: 12,
} as const

export type NbtTagType = (typeof NbtTag)[keyof typeof NbtTag]

export type NbtValue =
  | { type: "byte"; value: number }
  | { type: "short"; value: number }
  | { type: "int"; value: number }
  | { type: "long"; value: bigint }
  | { type: "float"; value: number }
  | { type: "double"; value: number }
  | { type: "byteArray"; value: Uint8Array }
  | { type: "string"; value: string }
  | { type: "list"; elementType: NbtTagType; value: NbtValue[] }
  | { type: "compound"; value: Record<string, NbtValue> }
  | { type: "intArray"; value: number[] }
  | { type: "longArray"; value: bigint[] }

const MAX_NBT_DEPTH = 512

function checkLength(reader: Reader, length: number, minBytes: number): void {
  if (length < 0 || length * minBytes > reader.remaining) {
    throw new ProtocolError(`invalid NBT length ${length}, ${reader.remaining} bytes left`)
  }
}

export function readNbtPayload(reader: Reader, tag: NbtTagType): NbtValue {
  return readPayload(reader, tag, 0)
}

function readPayload(reader: Reader, tag: NbtTagType, depth: number): NbtValue {
  if (depth > MAX_NBT_DEPTH) throw new ProtocolError("NBT nesting too deep")
  switch (tag) {
    case NbtTag.byte:
      return { type: "byte", value: reader.readI8() }
    case NbtTag.short:
      return { type: "short", value: reader.readI16() }
    case NbtTag.int:
      return { type: "int", value: reader.readI32() }
    case NbtTag.long:
      return { type: "long", value: reader.readI64() }
    case NbtTag.float:
      return { type: "float", value: reader.readF32() }
    case NbtTag.double:
      return { type: "double", value: reader.readF64() }
    case NbtTag.byteArray: {
      const length = reader.readI32()
      checkLength(reader, length, 1)
      return { type: "byteArray", value: reader.readBytes(length) }
    }
    case NbtTag.string:
      return { type: "string", value: readNbtString(reader) }
    case NbtTag.list: {
      const element = reader.readU8() as NbtTagType
      const length = reader.readI32()
      if (element > NbtTag.longArray) throw new ProtocolError(`invalid NBT list element ${element}`)
      if (length === 0) return { type: "list", elementType: element, value: [] }
      if (element === NbtTag.end) throw new ProtocolError(`invalid NBT list element ${element}`)
      checkLength(reader, length, 1)
      const values: NbtValue[] = []
      for (let i = 0; i < length; i++) values.push(readPayload(reader, element, depth + 1))
      return { type: "list", elementType: element, value: values }
    }
    case NbtTag.compound: {
      const value: Record<string, NbtValue> = Object.create(null)
      while (true) {
        const childTag = reader.readU8() as NbtTagType
        if (childTag === NbtTag.end) break
        if (childTag > NbtTag.longArray) throw new ProtocolError(`unknown NBT tag ${childTag}`)
        const name = readNbtString(reader)
        Object.defineProperty(value, name, {
          value: readPayload(reader, childTag, depth + 1),
          enumerable: true,
          writable: true,
          configurable: true,
        })
      }
      return { type: "compound", value }
    }
    case NbtTag.intArray: {
      const length = reader.readI32()
      checkLength(reader, length, 4)
      const value: number[] = []
      for (let i = 0; i < length; i++) value.push(reader.readI32())
      return { type: "intArray", value }
    }
    case NbtTag.longArray: {
      const length = reader.readI32()
      checkLength(reader, length, 8)
      const value: bigint[] = []
      for (let i = 0; i < length; i++) value.push(reader.readI64())
      return { type: "longArray", value }
    }
    default:
      throw new ProtocolError(`unknown NBT tag ${tag}`)
  }
}

export function readAnonymousNbt(reader: Reader): NbtValue {
  const tag = reader.readU8() as NbtTagType
  if (tag === NbtTag.end) return { type: "compound", value: {} }
  return readNbtPayload(reader, tag)
}

export function readOptionalNbt(reader: Reader): NbtValue | null {
  const tag = reader.readU8() as NbtTagType
  if (tag === NbtTag.end) return null
  return readNbtPayload(reader, tag)
}

export function writeNbtPayload(writer: Writer, tag: NbtValue): void {
  switch (tag.type) {
    case "byte":
      writer.writeI8(tag.value)
      break
    case "short":
      writer.writeI16(tag.value)
      break
    case "int":
      writer.writeI32(tag.value)
      break
    case "long":
      writer.writeI64(tag.value)
      break
    case "float":
      writer.writeF32(tag.value)
      break
    case "double":
      writer.writeF64(tag.value)
      break
    case "byteArray":
      writer.writeI32(tag.value.byteLength).writeBytes(tag.value)
      break
    case "string":
      writeNbtString(writer, tag.value)
      break
    case "list":
      if (tag.value.some((item) => tagId(item) !== tag.elementType))
        throw new ProtocolError(`NBT list elements must match tag type ${tag.elementType}`)
      writer.writeU8(tag.elementType).writeI32(tag.value.length)
      for (const item of tag.value) writeNbtPayload(writer, item)
      break
    case "compound":
      for (const [name, child] of Object.entries(tag.value)) {
        writer.writeU8(tagId(child))
        writeNbtString(writer, name)
        writeNbtPayload(writer, child)
      }
      writer.writeU8(NbtTag.end)
      break
    case "intArray":
      writer.writeI32(tag.value.length)
      for (const item of tag.value) writer.writeI32(item)
      break
    case "longArray":
      writer.writeI32(tag.value.length)
      for (const item of tag.value) writer.writeI64(item)
      break
  }
}

export function tagId(tag: NbtValue): NbtTagType {
  switch (tag.type) {
    case "byte":
      return NbtTag.byte
    case "short":
      return NbtTag.short
    case "int":
      return NbtTag.int
    case "long":
      return NbtTag.long
    case "float":
      return NbtTag.float
    case "double":
      return NbtTag.double
    case "byteArray":
      return NbtTag.byteArray
    case "string":
      return NbtTag.string
    case "list":
      return NbtTag.list
    case "compound":
      return NbtTag.compound
    case "intArray":
      return NbtTag.intArray
    case "longArray":
      return NbtTag.longArray
  }
}

export function writeAnonymousNbt(writer: Writer, tag: NbtValue): void {
  writer.writeU8(tagId(tag))
  writeNbtPayload(writer, tag)
}

export function writeOptionalNbt(writer: Writer, tag: NbtValue | null): void {
  if (!tag) writer.writeU8(NbtTag.end)
  else writeAnonymousNbt(writer, tag)
}

export function nbtToPlain(tag: NbtValue): unknown {
  switch (tag.type) {
    case "byte":
    case "short":
    case "int":
    case "float":
    case "double":
      return tag.value
    case "long":
      return tag.value
    case "string":
      return tag.value
    case "byteArray":
      return Buffer.from(tag.value).toString("base64")
    case "intArray":
      return tag.value
    case "longArray":
      return tag.value
    case "list":
      return tag.value.map(nbtToPlain)
    case "compound": {
      return Object.fromEntries(Object.entries(tag.value).map(([key, value]) => [key, nbtToPlain(value)]))
    }
  }
}

export function getCompound(tag: NbtValue | null | undefined, key: string): NbtValue | undefined {
  return tag?.type === "compound" ? tag.value[key] : undefined
}

export function getString(tag: NbtValue | null | undefined, key: string): string | undefined {
  const value = getCompound(tag, key)
  return value?.type === "string" ? value.value : undefined
}

export function getNumber(tag: NbtValue | null | undefined, key: string): number | undefined {
  const value = getCompound(tag, key)
  if (!value) return undefined
  switch (value.type) {
    case "byte":
    case "short":
    case "int":
    case "float":
    case "double":
      return value.value
    case "long":
      return Number(value.value)
    default:
      return undefined
  }
}
