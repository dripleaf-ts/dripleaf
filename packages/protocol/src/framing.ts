import { createCipheriv, createDecipheriv } from "node:crypto"
import { deflateSync, inflateSync } from "node:zlib"
import { Reader, Writer } from "@dripleaf/codec"
import { Cfb8 } from "./aes"

type Cipher = ReturnType<typeof createCipheriv>
type Decipher = ReturnType<typeof createDecipheriv>

function nativeCiphers(secret: Uint8Array): { cipher: Cipher; decipher: Decipher } | null {
  try {
    return {
      cipher: createCipheriv("aes-128-cfb8", secret, secret),
      decipher: createDecipheriv("aes-128-cfb8", secret, secret),
    }
  } catch {
    return null
  }
}

export class Encryption {
  private readonly cipher?: Cipher
  private readonly decipher?: Decipher
  private readonly jsEncrypt: Cfb8
  private readonly jsDecrypt: Cfb8

  constructor(secret: Uint8Array) {
    const native = nativeCiphers(secret)
    this.cipher = native?.cipher
    this.decipher = native?.decipher
    this.jsEncrypt = new Cfb8(secret)
    this.jsDecrypt = new Cfb8(secret)
  }

  encrypt(bytes: Uint8Array): Uint8Array {
    return this.cipher ? this.cipher.update(bytes) : this.jsEncrypt.encrypt(bytes)
  }

  decrypt(bytes: Uint8Array): Uint8Array {
    return this.decipher ? this.decipher.update(bytes) : this.jsDecrypt.decrypt(bytes)
  }
}

export class FrameEncoder {
  compressionThreshold: number | null = null
  encryption: Encryption | null = null

  encode(packetId: number, payload: Uint8Array): Uint8Array {
    const writer = new Writer().writeVarInt(packetId).writeBytes(payload)
    const packet = writer.finish()

    let body: Uint8Array
    if (this.compressionThreshold !== null) {
      if (packet.byteLength >= this.compressionThreshold) {
        body = Buffer.concat([Buffer.from(new Writer().writeVarInt(packet.byteLength).finish()), deflateSync(packet)])
      } else {
        body = Buffer.concat([Buffer.from([0]), Buffer.from(packet)])
      }
    } else {
      body = packet
    }

    if (body.byteLength > MAX_FRAME_SIZE) throw new Error(`packet is too large: ${body.byteLength} bytes`)
    const frame = Buffer.concat([Buffer.from(new Writer().writeVarInt(body.byteLength).finish()), Buffer.from(body)])
    return this.encryption ? this.encryption.encrypt(frame) : frame
  }

  encodeRaw(packet: Uint8Array): Uint8Array {
    const frame = Buffer.concat([
      Buffer.from(new Writer().writeVarInt(packet.byteLength).finish()),
      Buffer.from(packet),
    ])
    return this.encryption ? this.encryption.encrypt(frame) : frame
  }
}

const MAX_FRAME_SIZE = 2 * 1024 * 1024

export class FrameDecoder {
  private chunks: Buffer[] = []
  private buffered = 0
  compressionThreshold: number | null = null
  encryption: Encryption | null = null

  constructor(private readonly onPacket: (packet: Uint8Array) => void) {}

  clearBuffered(): void {
    this.chunks = []
    this.buffered = 0
  }

  push(chunk: Uint8Array): void {
    let data = Buffer.from(chunk)
    if (this.encryption) data = Buffer.from(this.encryption.decrypt(data))
    if (data.length === 0) return
    // accumulate without recopying: concat only happens once a whole
    // frame is buffered, so drip-fed incomplete frames stay linear
    this.chunks.push(data)
    this.buffered += data.length
    this.drain()
  }

  private peek(count: number): Buffer {
    const parts: Buffer[] = []
    let needed = count
    for (const chunk of this.chunks) {
      if (needed <= 0) break
      const part = chunk.subarray(0, needed)
      parts.push(part)
      needed -= part.length
    }
    return parts.length === 1 ? parts[0]! : Buffer.concat(parts)
  }

  private drain(): void {
    while (true) {
      if (this.buffered === 0) return
      const header = readVarIntAt(this.peek(5), 0)
      if (!header) return
      const [length, prefixSize] = header
      if (length > MAX_FRAME_SIZE) throw new Error(`frame is too large: ${length} bytes`)
      if (length === 0) throw new Error("zero-length frame")
      if (this.buffered < prefixSize + length) return

      const all = this.chunks.length === 1 ? this.chunks[0]! : Buffer.concat(this.chunks, this.buffered)
      const body = all.subarray(prefixSize, prefixSize + length)
      const remainder = all.subarray(prefixSize + length)
      this.chunks = remainder.length > 0 ? [Buffer.from(remainder)] : []
      this.buffered = remainder.length

      if (this.compressionThreshold !== null) {
        const size = readVarIntAt(body, 0)
        if (!size) throw new Error("compressed frame has no data length")
        const [dataLength, sizePrefix] = size
        if (dataLength > MAX_FRAME_SIZE) throw new Error(`compressed frame is too large: ${dataLength} bytes`)
        if (dataLength === 0) {
          this.onPacket(body.subarray(sizePrefix))
        } else {
          const inflated = inflateSync(body.subarray(sizePrefix), { maxOutputLength: MAX_FRAME_SIZE })
          if (inflated.byteLength !== dataLength)
            throw new Error(`bad decompressed length ${inflated.byteLength} != ${dataLength}`)
          this.onPacket(inflated)
        }
      } else {
        this.onPacket(body)
      }
    }
  }
}

export function readVarIntAt(buffer: Uint8Array, offset: number): [number, number] | null {
  let result = 0
  for (let i = 0; i < 5; i++) {
    if (offset + i >= buffer.byteLength) return null
    const byte = buffer[offset + i]
    result |= (byte & 0x7f) << (i * 7)
    if ((byte & 0x80) === 0) return [result >>> 0, i + 1]
  }
  throw new Error("VarInt is longer than 5 bytes")
}

export function decodePacket(packet: Uint8Array): { id: number; payload: Uint8Array } {
  const reader = new Reader(packet)
  const id = reader.readVarInt()
  return { id, payload: reader.readRest() }
}
