import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { tab: string | null }

export class PlayClientboundSelectAdvancementsTabPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 87
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "select_advancements_tab"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSelectAdvancementsTabPacket {
    return new PlayClientboundSelectAdvancementsTabPacket({ tab: reader.readBool() ? reader.readString() : null })
  }

  write(writer: Writer): void {
    writer.writeBool(this.data.tab !== null)
    if (this.data.tab) writer.writeString(this.data.tab)
  }
}
