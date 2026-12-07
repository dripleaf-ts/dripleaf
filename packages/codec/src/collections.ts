import type { Reader, Writer } from "./binary"

export const empty = () => undefined

export const noop = () => {}

export function readArray<T>(reader: Reader, read: (reader: Reader) => T): T[] {
  const length = reader.readVarInt()

  if (length < 0 || length > reader.remaining)
    throw new Error(`invalid array length ${length}, ${reader.remaining} bytes left`)
  const values: T[] = []
  for (let i = 0; i < length; i++) values.push(read(reader))
  return values
}

export function writeArray<T>(writer: Writer, values: readonly T[], write: (writer: Writer, value: T) => void): void {
  writer.writeVarInt(values.length)
  for (const value of values) write(writer, value)
}

export function readLongArray(reader: Reader): bigint[] {
  return readArray(reader, (r) => r.readI64())
}

export function writeLongArray(writer: Writer, values: readonly bigint[]): void {
  writeArray(writer, values, (w, value) => w.writeI64(value))
}

export function readByteArrays(reader: Reader): Uint8Array[] {
  return readArray(reader, (r) => r.readByteArray())
}

export function writeByteArrays(writer: Writer, values: readonly Uint8Array[]): void {
  writeArray(writer, values, (w, value) => w.writeByteArray(value))
}
