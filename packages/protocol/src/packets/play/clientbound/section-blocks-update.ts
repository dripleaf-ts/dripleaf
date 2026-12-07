import { Reader, SectionBlockUpdate, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = SectionBlockUpdate

export class PlayClientboundSectionBlocksUpdatePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 86
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "section_blocks_update"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSectionBlocksUpdatePacket {
    const packed = reader.readI64()
    const sectionX = Number(BigInt.asIntN(22, packed >> 42n))
    const sectionY = Number(BigInt.asIntN(20, packed & 0xfffffn))
    const sectionZ = Number(BigInt.asIntN(22, (packed >> 20n) & 0x3fffffn))
    const blocks = readArray(reader, (rr) => {
      const value = rr.readVarLong()
      return {
        stateId: Number(value >> 12n),
        x: Number((value >> 8n) & 15n),
        y: Number(value & 15n),
        z: Number((value >> 4n) & 15n),
      }
    })
    return new PlayClientboundSectionBlocksUpdatePacket(new SectionBlockUpdate(sectionX, sectionY, sectionZ, blocks))
  }

  write(writer: Writer): void {
    const packed =
      ((BigInt(this.data.sectionX) & 0x3fffffn) << 42n) |
      (BigInt(this.data.sectionY) & 0xfffffn) |
      ((BigInt(this.data.sectionZ) & 0x3fffffn) << 20n)
    writer.writeI64(packed)
    writeArray(writer, this.data.blocks, (ww, b) =>
      ww.writeVarLong((BigInt(b.stateId) << 12n) | BigInt((b.x << 8) | (b.z << 4) | b.y)),
    )
  }
}
