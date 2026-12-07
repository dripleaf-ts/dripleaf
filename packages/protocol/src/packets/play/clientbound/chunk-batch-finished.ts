import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { batchSize: number }

export class PlayClientboundChunkBatchFinishedPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 11
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "chunk_batch_finished"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundChunkBatchFinishedPacket {
    return new PlayClientboundChunkBatchFinishedPacket({ batchSize: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.batchSize)
  }
}
