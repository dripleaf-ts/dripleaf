import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { text: ChatComponent }

export class PlayClientboundSetTitleTextPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 116
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_title_text"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetTitleTextPacket {
    return new PlayClientboundSetTitleTextPacket({ text: readChat(reader) })
  }

  write(writer: Writer): void {
    writeChat(writer, this.data.text)
  }
}
