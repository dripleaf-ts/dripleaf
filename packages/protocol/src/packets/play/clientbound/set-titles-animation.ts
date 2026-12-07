import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { fadeIn: number; stay: number; fadeOut: number }

export class PlayClientboundSetTitlesAnimationPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 117
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_titles_animation"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetTitlesAnimationPacket {
    return new PlayClientboundSetTitlesAnimationPacket({
      fadeIn: reader.readU32(),
      stay: reader.readU32(),
      fadeOut: reader.readU32(),
    })
  }

  write(writer: Writer): void {
    writer.writeU32(this.data.fadeIn).writeU32(this.data.stay).writeU32(this.data.fadeOut)
  }
}
