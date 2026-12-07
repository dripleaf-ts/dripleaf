import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { x: number; z: number }

export class PlayClientboundSetChunkCacheCenterPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 96
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_chunk_cache_center"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetChunkCacheCenterPacket {
    return new PlayClientboundSetChunkCacheCenterPacket({ x: reader.readVarIntSigned(), z: reader.readVarIntSigned() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.x).writeVarInt(this.data.z)
  }
}
