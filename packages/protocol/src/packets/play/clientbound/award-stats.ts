import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { stats: { kind: number; value: number; count: number }[] }

export class PlayClientboundAwardStatsPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 3
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "award_stats"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundAwardStatsPacket {
    return new PlayClientboundAwardStatsPacket({
      stats: readArray(reader, (rr) => ({ kind: rr.readVarInt(), value: rr.readVarInt(), count: rr.readVarInt() })),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.stats, (ww, stat) =>
      ww.writeVarInt(stat.kind).writeVarInt(stat.value).writeVarInt(stat.count),
    )
  }
}
