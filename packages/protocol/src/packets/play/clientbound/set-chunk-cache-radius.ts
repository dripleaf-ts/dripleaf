import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { radius: number }

export class PlayClientboundSetChunkCacheRadiusPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 97
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_chunk_cache_radius"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetChunkCacheRadiusPacket {
    return new PlayClientboundSetChunkCacheRadiusPacket({ radius: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.radius)
  }
}
