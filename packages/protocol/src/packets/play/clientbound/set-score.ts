import {
  Reader,
  Writer,
  readChat,
  readNumberFormat,
  writeChat,
  writeNumberFormat,
  type ScoreUpdate,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = ScoreUpdate

export class PlayClientboundSetScorePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 112
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_score"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetScorePacket {
    return new PlayClientboundSetScorePacket({
      owner: reader.readString(),
      objectiveName: reader.readString(),
      score: reader.readVarIntSigned(),
      display: reader.readBool() ? readChat(reader) : null,
      numberFormat: reader.readBool() ? readNumberFormat(reader) : null,
    })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.owner).writeString(this.data.objectiveName).writeVarInt(this.data.score)
    writer.writeBool(this.data.display !== null)
    if (this.data.display !== null) writeChat(writer, this.data.display)
    writer.writeBool(this.data.numberFormat !== null)
    if (this.data.numberFormat) writeNumberFormat(writer, this.data.numberFormat)
  }
}
