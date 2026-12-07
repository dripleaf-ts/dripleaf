import { ProtocolError, Reader, Writer } from "@dripleaf/codec"
import type { Direction, SendablePacket, State } from "../packet-payloads"

interface PacketStatics {
  readonly id: number
  readonly state: State
  readonly direction: Direction
  readonly name: string
}

export abstract class Packet<D, TDirection extends Direction = Direction> implements SendablePacket<TDirection> {
  abstract readonly data: D
  abstract write(writer: Writer): void

  get id(): number {
    return (this.constructor as unknown as PacketStatics).id
  }

  get state(): State {
    return (this.constructor as unknown as PacketStatics).state
  }

  get direction(): TDirection {
    return (this.constructor as unknown as PacketStatics).direction as TDirection
  }

  get name(): string {
    return (this.constructor as unknown as PacketStatics).name
  }

  toBuffer(): Uint8Array {
    const writer = new Writer()
    this.write(writer)
    return writer.finish()
  }

  static fromBuffer<T>(
    this: { read(reader: Reader): T; readonly id: number; readonly state: State; readonly name: string },
    bytes: Uint8Array,
  ): T {
    try {
      return this.read(new Reader(bytes))
    } catch (error) {
      if (!(error instanceof ProtocolError)) throw error
      throw new ProtocolError(
        `failed to decode ${this.state} 0x${this.id.toString(16)} ${this.name}: ${error.message}`,
        { state: this.state, id: this.id, packet: this.name },
        { cause: error },
      )
    }
  }
}
