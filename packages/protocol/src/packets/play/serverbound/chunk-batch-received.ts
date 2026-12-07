import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { chunksPerTick: number }

export class PlayServerboundChunkBatchReceivedPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 11
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "chunk_batch_received"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundChunkBatchReceivedPacket {
    return new PlayServerboundChunkBatchReceivedPacket({ chunksPerTick: reader.readF32() })
  }

  write(writer: Writer): void {
    writer.writeF32(this.data.chunksPerTick)
  }
}
