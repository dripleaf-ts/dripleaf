import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { action: number; tab: string | null }

export class PlayServerboundSeenAdvancementsPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 51
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "seen_advancements"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSeenAdvancementsPacket {
    return new PlayServerboundSeenAdvancementsPacket({
      action: reader.readVarInt(),
      tab: reader.readBool() ? reader.readString() : null,
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.action).writeBool(this.data.tab !== null)
    if (this.data.tab !== null) writer.writeString(this.data.tab)
  }
}
