import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { text: ChatComponent }

export class PlayClientboundSetSubtitleTextPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 114
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_subtitle_text"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetSubtitleTextPacket {
    return new PlayClientboundSetSubtitleTextPacket({ text: readChat(reader) })
  }

  write(writer: Writer): void {
    writeChat(writer, this.data.text)
  }
}
