import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { absolute: Vec3; relative: Vec3 }

export class PlayClientboundGameTestHighlightPosPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 41
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "game_test_highlight_pos"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundGameTestHighlightPosPacket {
    return new PlayClientboundGameTestHighlightPosPacket({
      absolute: reader.readPosition(),
      relative: reader.readPosition(),
    })
  }

  write(writer: Writer): void {
    writer.writePosition(this.data.absolute).writePosition(this.data.relative)
  }
}
