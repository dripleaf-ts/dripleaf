import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { size: number }

export class PlayClientboundSetBorderSizePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 92
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_border_size"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetBorderSizePacket {
    return new PlayClientboundSetBorderSizePacket({ size: reader.readF64() })
  }

  write(writer: Writer): void {
    writer.writeF64(this.data.size)
  }
}
