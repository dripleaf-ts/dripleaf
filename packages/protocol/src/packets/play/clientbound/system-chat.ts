import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { content: ChatComponent; actionBar: boolean }

export class PlayClientboundSystemChatPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 124
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "system_chat"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSystemChatPacket {
    return new PlayClientboundSystemChatPacket({
      content: readChat(reader),
      actionBar: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writeChat(writer, this.data.content)
    writer.writeBool(this.data.actionBar)
  }
}
