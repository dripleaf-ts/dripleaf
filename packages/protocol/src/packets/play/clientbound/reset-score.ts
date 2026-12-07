import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { owner: string; objectiveName: string | null }

export class PlayClientboundResetScorePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 80
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "reset_score"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundResetScorePacket {
    return new PlayClientboundResetScorePacket({
      owner: reader.readString(),
      objectiveName: reader.readBool() ? reader.readString() : null,
    })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.owner).writeBool(this.data.objectiveName !== null)
    if (this.data.objectiveName !== null) writer.writeString(this.data.objectiveName)
  }
}
