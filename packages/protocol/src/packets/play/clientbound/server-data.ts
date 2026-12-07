import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { motd: ChatComponent; icon: Uint8Array | null }

export class PlayClientboundServerDataPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 88
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "server_data"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundServerDataPacket {
    return new PlayClientboundServerDataPacket({
      motd: readChat(reader),
      icon: reader.readBool() ? reader.readByteArray() : null,
    })
  }

  write(writer: Writer): void {
    writeChat(writer, this.data.motd)
    writer.writeBool(!!this.data.icon)
    if (this.data.icon) writer.writeByteArray(this.data.icon)
  }
}
