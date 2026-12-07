import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { warningBlocks: number }

export class PlayClientboundSetBorderWarningDistancePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 94
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_border_warning_distance"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetBorderWarningDistancePacket {
    return new PlayClientboundSetBorderWarningDistancePacket({ warningBlocks: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.warningBlocks)
  }
}
