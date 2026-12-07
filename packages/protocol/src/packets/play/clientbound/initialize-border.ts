import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  centerX: number
  centerZ: number
  oldSize: number
  newSize: number
  lerpTime: bigint
  absoluteMaxSize: number
  warningBlocks: number
  warningTime: number
}

export class PlayClientboundInitializeBorderPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 44
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "initialize_border"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundInitializeBorderPacket {
    return new PlayClientboundInitializeBorderPacket({
      centerX: reader.readF64(),
      centerZ: reader.readF64(),
      oldSize: reader.readF64(),
      newSize: reader.readF64(),
      lerpTime: reader.readVarLong(),
      absoluteMaxSize: reader.readVarInt(),
      warningBlocks: reader.readVarInt(),
      warningTime: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeF64(this.data.centerX)
      .writeF64(this.data.centerZ)
      .writeF64(this.data.oldSize)
      .writeF64(this.data.newSize)
    writer
      .writeVarLong(this.data.lerpTime)
      .writeVarInt(this.data.absoluteMaxSize)
      .writeVarInt(this.data.warningBlocks)
      .writeVarInt(this.data.warningTime)
  }
}
