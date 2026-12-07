import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class PlayClientboundChunkBatchStartPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 12
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "chunk_batch_start"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): PlayClientboundChunkBatchStartPacket {
    return new PlayClientboundChunkBatchStartPacket(undefined)
  }

  write(_writer: Writer): void {}
}
