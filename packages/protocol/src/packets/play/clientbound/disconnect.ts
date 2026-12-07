import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { reason: ChatComponent }

export class PlayClientboundDisconnectPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 32
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "disconnect"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundDisconnectPacket {
    return new PlayClientboundDisconnectPacket({ reason: readChat(reader) })
  }

  write(writer: Writer): void {
    writeChat(writer, this.data.reason)
  }
}
