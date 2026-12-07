import { Reader, Writer, toChatComponent, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { reason: ChatComponent }

export class LoginClientboundDisconnectPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 0
  static readonly state = "login" as const
  static readonly direction = "toClient" as const
  static readonly name = "disconnect"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): LoginClientboundDisconnectPacket {
    return new LoginClientboundDisconnectPacket({ reason: toChatComponent(JSON.parse(reader.readString(32767))) })
  }

  write(writer: Writer): void {
    writer.writeString(JSON.stringify(this.data.reason))
  }
}
