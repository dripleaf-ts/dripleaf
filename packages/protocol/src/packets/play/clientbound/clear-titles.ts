import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { resetTimes: boolean }

export class PlayClientboundClearTitlesPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 14
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "clear_titles"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundClearTitlesPacket {
    return new PlayClientboundClearTitlesPacket({ resetTimes: reader.readBool() })
  }

  write(writer: Writer): void {
    writer.writeBool(this.data.resetTimes)
  }
}
