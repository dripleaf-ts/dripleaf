import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { messageId: number; channel: string; data: Uint8Array }

export class LoginClientboundLoginPluginRequestPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 4
  static readonly state = "login" as const
  static readonly direction = "toClient" as const
  static readonly name = "login_plugin_request"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): LoginClientboundLoginPluginRequestPacket {
    return new LoginClientboundLoginPluginRequestPacket({
      messageId: reader.readVarInt(),
      channel: reader.readString(),
      data: reader.readRest(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.messageId).writeString(this.data.channel).writeBytes(this.data.data)
  }
}
