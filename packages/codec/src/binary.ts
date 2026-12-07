export interface ProtocolErrorContext {
  state?: string
  id?: number
  packet?: string
  field?: string
}

export class ProtocolError extends Error {
  constructor(
    message: string,
    readonly context: ProtocolErrorContext = {},
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = "ProtocolError"
  }
}

export class PartialReadError extends ProtocolError {
  constructor(needed: number, available: number) {
    super(`need ${needed} bytes, only ${available} left`)
    this.name = "PartialReadError"
  }
}

export class Vec3 {
  constructor(
    public x: number,
    public y: number,
    public z: number,
  ) {}

  static of(x: number, y: number, z: number): Vec3 {
    return new Vec3(x, y, z)
  }
}

const textDecoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
const textEncoder = new TextEncoder()

export class Reader {
  readonly bytes: Uint8Array
  readonly view: DataView
  offset = 0

  constructor(source: Uint8Array | ArrayBuffer) {
    this.bytes = source instanceof Uint8Array ? source : new Uint8Array(source)
    this.view = new DataView(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength)
  }

  get remaining(): number {
    return this.bytes.byteLength - this.offset
  }

  private need(n: number): void {
    if (this.offset + n > this.bytes.byteLength) throw new PartialReadError(n, this.remaining)
  }

  skip(n: number): void {
    this.need(n)
    this.offset += n
  }

  readU8(): number {
    this.need(1)
    return this.view.getUint8(this.offset++)
  }

  readI8(): number {
    this.need(1)
    return this.view.getInt8(this.offset++)
  }

  readU16(): number {
    this.need(2)
    const value = this.view.getUint16(this.offset)
    this.offset += 2
    return value
  }

  readI16(): number {
    this.need(2)
    const value = this.view.getInt16(this.offset)
    this.offset += 2
    return value
  }

  readU32(): number {
    this.need(4)
    const value = this.view.getUint32(this.offset)
    this.offset += 4
    return value
  }

  readI32(): number {
    this.need(4)
    const value = this.view.getInt32(this.offset)
    this.offset += 4
    return value
  }

  readU64(): bigint {
    this.need(8)
    const value = this.view.getBigUint64(this.offset)
    this.offset += 8
    return value
  }

  readI64(): bigint {
    this.need(8)
    const value = this.view.getBigInt64(this.offset)
    this.offset += 8
    return value
  }

  readF32(): number {
    this.need(4)
    const value = this.view.getFloat32(this.offset)
    this.offset += 4
    return value
  }

  readF64(): number {
    this.need(8)
    const value = this.view.getFloat64(this.offset)
    this.offset += 8
    return value
  }

  readBool(): boolean {
    return this.readU8() !== 0
  }

  readVarInt(): number {
    let result = 0
    for (let shift = 0; shift < 35; shift += 7) {
      const byte = this.readU8()
      result |= (byte & 0x7f) << shift
      if ((byte & 0x80) === 0) return result >>> 0
    }
    throw new ProtocolError("VarInt is longer than 5 bytes")
  }

  readVarIntSigned(): number {
    return this.readVarInt() | 0
  }

  readVarLong(): bigint {
    let result = 0n
    for (let shift = 0n; shift < 70n; shift += 7n) {
      const byte = this.readU8()
      result |= BigInt(byte & 0x7f) << shift
      if ((byte & 0x80) === 0) return BigInt.asUintN(64, result)
    }
    throw new ProtocolError("VarLong is longer than 10 bytes")
  }

  readVarLongSigned(): bigint {
    return BigInt.asIntN(64, this.readVarLong())
  }

  readString(maxLength = 32767): string {
    const length = this.readVarInt()
    if (length > maxLength * 4) throw new ProtocolError(`string length ${length} exceeds ${maxLength}`)
    this.need(length)
    let value: string
    try {
      value = textDecoder.decode(this.bytes.subarray(this.offset, this.offset + length))
    } catch (cause) {
      throw new ProtocolError("invalid UTF-8 string", {}, { cause })
    }
    if (value.length > maxLength) throw new ProtocolError(`string length ${value.length} exceeds ${maxLength}`)
    this.offset += length
    return value
  }

  readUUID(): string {
    this.need(16)
    const hex = Buffer.from(this.bytes.subarray(this.offset, this.offset + 16)).toString("hex")
    this.offset += 16
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }

  readPosition(): Vec3 {
    const packed = this.readI64()
    return unpackPosition(packed)
  }

  readBytes(n: number): Uint8Array {
    this.need(n)
    const value = this.bytes.slice(this.offset, this.offset + n)
    this.offset += n
    return value
  }

  readByteArray(): Uint8Array {
    return this.readBytes(this.readVarInt())
  }

  readRest(): Uint8Array {
    const value = this.bytes.slice(this.offset)
    this.offset = this.bytes.byteLength
    return value
  }
}

export class Writer {
  private buffer = new Uint8Array(512)
  private view = new DataView(this.buffer.buffer)
  offset = 0

  private grow(n: number): void {
    const needed = this.offset + n
    if (needed <= this.buffer.byteLength) return
    let size = this.buffer.byteLength * 2
    while (size < needed) size *= 2
    const next = new Uint8Array(size)
    next.set(this.buffer)
    this.buffer = next
    this.view = new DataView(next.buffer)
  }

  writeU8(value: number): this {
    this.grow(1)
    this.view.setUint8(this.offset++, value & 0xff)
    return this
  }

  writeI8(value: number): this {
    this.grow(1)
    this.view.setInt8(this.offset++, value)
    return this
  }

  writeU16(value: number): this {
    this.grow(2)
    this.view.setUint16(this.offset, value & 0xffff)
    this.offset += 2
    return this
  }

  writeI16(value: number): this {
    this.grow(2)
    this.view.setInt16(this.offset, value)
    this.offset += 2
    return this
  }

  writeU32(value: number): this {
    this.grow(4)
    this.view.setUint32(this.offset, value >>> 0)
    this.offset += 4
    return this
  }

  writeI32(value: number): this {
    this.grow(4)
    this.view.setInt32(this.offset, value)
    this.offset += 4
    return this
  }

  writeU64(value: bigint): this {
    this.grow(8)
    this.view.setBigUint64(this.offset, BigInt.asUintN(64, value))
    this.offset += 8
    return this
  }

  writeI64(value: bigint): this {
    this.grow(8)
    this.view.setBigInt64(this.offset, BigInt.asIntN(64, value))
    this.offset += 8
    return this
  }

  writeF32(value: number): this {
    this.grow(4)
    this.view.setFloat32(this.offset, value)
    this.offset += 4
    return this
  }

  writeF64(value: number): this {
    this.grow(8)
    this.view.setFloat64(this.offset, value)
    this.offset += 8
    return this
  }

  writeBool(value: boolean): this {
    return this.writeU8(value ? 1 : 0)
  }

  writeVarInt(value: number): this {
    let v = value >>> 0
    while (v >= 0x80) {
      this.writeU8((v & 0x7f) | 0x80)
      v >>>= 7
    }
    return this.writeU8(v)
  }

  writeVarLong(value: bigint): this {
    let v = BigInt.asUintN(64, value)
    while (v >= 0x80n) {
      this.writeU8(Number(v & 0x7fn) | 0x80)
      v >>= 7n
    }
    return this.writeU8(Number(v))
  }

  writeString(value: string): this {
    const encoded = textEncoder.encode(value)
    this.writeVarInt(encoded.byteLength)
    return this.writeBytes(encoded)
  }

  writeUUID(value: string): this {
    return this.writeBytes(uuidToBytes(value))
  }

  writePosition(pos: Vec3): this {
    return this.writeI64(packPosition(pos))
  }

  writeBytes(bytes: Uint8Array): this {
    this.grow(bytes.byteLength)
    this.buffer.set(bytes, this.offset)
    this.offset += bytes.byteLength
    return this
  }

  writeByteArray(bytes: Uint8Array): this {
    this.writeVarInt(bytes.byteLength)
    return this.writeBytes(bytes)
  }

  finish(): Uint8Array {
    return this.buffer.slice(0, this.offset)
  }
}

export function packPosition(pos: Vec3): bigint {
  const x = BigInt(pos.x & 0x3ffffff)
  const z = BigInt(pos.z & 0x3ffffff)
  const y = BigInt(pos.y & 0xfff)
  return BigInt.asIntN(64, (x << 38n) | (z << 12n) | y)
}

export function unpackPosition(packed: bigint): Vec3 {
  const x = Number(packed >> 38n)
  const z = Number((packed >> 12n) & 0x3ffffffn)
  const y = Number(packed & 0xfffn)
  return new Vec3(x >= 1 << 25 ? x - (1 << 26) : x, y >= 1 << 11 ? y - (1 << 12) : y, z >= 1 << 25 ? z - (1 << 26) : z)
}

export function uuidFromBytes(bytes: Uint8Array): string {
  const hex = Buffer.from(bytes).toString("hex")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function uuidToBytes(uuid: string): Uint8Array {
  if (
    (uuid.length !== 32 && uuid.length !== 36) ||
    !/^(?:[0-9a-f]{32}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(uuid)
  )
    throw new ProtocolError(`bad UUID: ${uuid}`)
  return Buffer.from(uuid.replaceAll("-", ""), "hex")
}
