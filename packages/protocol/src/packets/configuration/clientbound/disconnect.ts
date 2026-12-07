import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { reason: ChatComponent }

export class ConfigurationClientboundDisconnectPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 2
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "disconnect"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundDisconnectPacket {
    return new ConfigurationClientboundDisconnectPacket({
      reason: readChat(reader),
    })
  }

  write(writer: Writer): void {
    writeChat(writer, this.data.reason)
  }
}
