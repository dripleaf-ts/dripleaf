import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { difficulty: number; locked: boolean }

export class PlayClientboundChangeDifficultyPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 10
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "change_difficulty"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundChangeDifficultyPacket {
    return new PlayClientboundChangeDifficultyPacket({ difficulty: reader.readVarInt(), locked: reader.readBool() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.difficulty).writeBool(this.data.locked)
  }
}
