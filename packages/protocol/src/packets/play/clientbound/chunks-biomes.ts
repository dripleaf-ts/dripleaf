import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { chunks: { x: number; z: number; buffer: Uint8Array }[] }

export class PlayClientboundChunksBiomesPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 13
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "chunks_biomes"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundChunksBiomesPacket {
    return new PlayClientboundChunksBiomesPacket({
      chunks: readArray(reader, (rr) => {
        const z = rr.readI32()
        const x = rr.readI32()
        return { x, z, buffer: rr.readByteArray() }
      }),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.chunks, (ww, chunk) =>
      ww.writeI32(chunk.z).writeI32(chunk.x).writeByteArray(chunk.buffer),
    )
  }
}
