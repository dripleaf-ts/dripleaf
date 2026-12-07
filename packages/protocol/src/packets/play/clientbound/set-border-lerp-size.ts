import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { oldSize: number; newSize: number; lerpTime: bigint }

export class PlayClientboundSetBorderLerpSizePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 91
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_border_lerp_size"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetBorderLerpSizePacket {
    return new PlayClientboundSetBorderLerpSizePacket({
      oldSize: reader.readF64(),
      newSize: reader.readF64(),
      lerpTime: reader.readVarLong(),
    })
  }

  write(writer: Writer): void {
    writer.writeF64(this.data.oldSize).writeF64(this.data.newSize).writeVarLong(this.data.lerpTime)
  }
}
