import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { header: ChatComponent; footer: ChatComponent }

export class PlayClientboundTabListPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 125
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "tab_list"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundTabListPacket {
    return new PlayClientboundTabListPacket({
      header: readChat(reader),
      footer: readChat(reader),
    })
  }

  write(writer: Writer): void {
    writeChat(writer, this.data.header)
    writeChat(writer, this.data.footer)
  }
}
