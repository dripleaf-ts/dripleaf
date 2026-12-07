import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { containerId: number; menuType: number; title: ChatComponent }

export class PlayClientboundOpenScreenPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 60
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "open_screen"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundOpenScreenPacket {
    return new PlayClientboundOpenScreenPacket({
      containerId: reader.readVarInt(),
      menuType: reader.readVarInt(),
      title: readChat(reader),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.containerId).writeVarInt(this.data.menuType)
    writeChat(writer, this.data.title)
  }
}
