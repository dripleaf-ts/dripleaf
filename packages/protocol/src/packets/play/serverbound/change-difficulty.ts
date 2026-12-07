import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { difficulty: number }

export class PlayServerboundChangeDifficultyPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 4
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "change_difficulty"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundChangeDifficultyPacket {
    return new PlayServerboundChangeDifficultyPacket({ difficulty: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.difficulty)
  }
}
