import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { flags: number }

export class PlayServerboundMovePlayerStatusOnlyPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 33
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "move_player_status_only"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundMovePlayerStatusOnlyPacket {
    return new PlayServerboundMovePlayerStatusOnlyPacket({ flags: reader.readU8() })
  }

  write(writer: Writer): void {
    writer.writeU8(this.data.flags)
  }
}
