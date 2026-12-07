import {
  ChunkData,
  NbtTag,
  Reader,
  Writer,
  readArray,
  readByteArrays,
  readHeightmaps,
  readOptionalNbt,
  writeAnonymousNbt,
  writeArray,
  writeByteArrays,
  writeHeightmaps,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = ChunkData

export class PlayClientboundLevelChunkWithLightPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 46
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "level_chunk_with_light"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundLevelChunkWithLightPacket {
    const x = reader.readI32()
    const z = reader.readI32()
    const heightmaps = readHeightmaps(reader)
    const data = reader.readByteArray()
    const blockEntities = readArray(reader, (rr) => {
      const packed = rr.readU8()
      const y = rr.readI16()
      const type = rr.readVarInt()
      const nbt = readOptionalNbt(rr)
      return { x: packed >> 4, y, z: packed & 15, type, nbt }
    })
    const skyLightMask = reader.readByteArray()
    const blockLightMask = reader.readByteArray()
    const emptySkyLightMask = reader.readByteArray()
    const emptyBlockLightMask = reader.readByteArray()
    const skyLight = readByteArrays(reader)
    const blockLight = readByteArrays(reader)
    return new PlayClientboundLevelChunkWithLightPacket(
      new ChunkData(
        x,
        z,
        heightmaps,
        data,
        blockEntities,
        skyLightMask,
        blockLightMask,
        emptySkyLightMask,
        emptyBlockLightMask,
        skyLight,
        blockLight,
      ),
    )
  }

  write(writer: Writer): void {
    writer.writeI32(this.data.x).writeI32(this.data.z)
    writeHeightmaps(writer, this.data.heightmaps)
    writer.writeByteArray(this.data.data)
    writeArray(writer, this.data.blockEntities, (ww, be) => {
      ww.writeU8(((be.x & 15) << 4) | (be.z & 15))
      ww.writeI16(be.y)
      ww.writeVarInt(be.type)
      if (be.nbt) writeAnonymousNbt(ww, be.nbt)
      else ww.writeU8(NbtTag.end)
    })
    writer.writeByteArray(this.data.skyLightMask)
    writer.writeByteArray(this.data.blockLightMask)
    writer.writeByteArray(this.data.emptySkyLightMask)
    writer.writeByteArray(this.data.emptyBlockLightMask)
    writeByteArrays(writer, this.data.skyLight)
    writeByteArrays(writer, this.data.blockLight)
  }
}
