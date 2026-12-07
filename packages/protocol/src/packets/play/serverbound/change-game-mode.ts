import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { mode: number }

export class PlayServerboundChangeGameModePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 5
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "change_game_mode"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundChangeGameModePacket {
    return new PlayServerboundChangeGameModePacket({ mode: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.mode)
  }
}
