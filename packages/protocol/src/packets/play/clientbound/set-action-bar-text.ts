import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { content: ChatComponent }

export class PlayClientboundSetActionBarTextPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 89
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_action_bar_text"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetActionBarTextPacket {
    return new PlayClientboundSetActionBarTextPacket({ content: readChat(reader) })
  }

  write(writer: Writer): void {
    writeChat(writer, this.data.content)
  }
}
