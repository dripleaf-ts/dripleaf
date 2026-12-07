import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { slot: number; objectiveName: string }

export class PlayClientboundSetDisplayObjectivePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 100
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_display_objective"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetDisplayObjectivePacket {
    return new PlayClientboundSetDisplayObjectivePacket({
      slot: reader.readVarInt(),
      objectiveName: reader.readString(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.slot).writeString(this.data.objectiveName)
  }
}
