import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { warningDelay: number }

export class PlayClientboundSetBorderWarningDelayPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 93
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_border_warning_delay"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetBorderWarningDelayPacket {
    return new PlayClientboundSetBorderWarningDelayPacket({ warningDelay: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.warningDelay)
  }
}
