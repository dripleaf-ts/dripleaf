import { Reader, Writer, readDebugValue, writeDebugValue } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { chunkPos: { x: number; z: number }; subscription: number; value: unknown }

export class PlayClientboundDebugChunkValuePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 27
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "debug/chunk_value"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundDebugChunkValuePacket {
    const packed = reader.readI64()
    const chunkPos = { x: Number(BigInt.asIntN(32, packed)), z: Number(BigInt.asIntN(32, packed >> 32n)) }
    const subscription = reader.readVarInt()
    const value = reader.readBool() ? readDebugValue(reader, subscription) : null
    return new PlayClientboundDebugChunkValuePacket({ chunkPos, subscription, value })
  }

  write(writer: Writer): void {
    writer
      .writeI64((BigInt(this.data.chunkPos.z) << 32n) | (BigInt(this.data.chunkPos.x) & 0xffffffffn))
      .writeVarInt(this.data.subscription)
    writer.writeBool(this.data.value !== null)
    if (this.data.value !== null) writeDebugValue(writer, this.data.subscription, this.data.value)
  }
}
