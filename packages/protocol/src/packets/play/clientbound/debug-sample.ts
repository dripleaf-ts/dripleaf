import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { sample: bigint[]; type: number }

export class PlayClientboundDebugSamplePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 30
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "debug_sample"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundDebugSamplePacket {
    return new PlayClientboundDebugSamplePacket({
      sample: readArray(reader, (rr) => rr.readU64()),
      type: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.sample, (ww, value) => ww.writeU64(value))
    writer.writeVarInt(this.data.type)
  }
}
