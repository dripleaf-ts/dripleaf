import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { messageId: number; successful: boolean; data: Uint8Array }

export class LoginServerboundLoginPluginResponsePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 2
  static readonly state = "login" as const
  static readonly direction = "toServer" as const
  static readonly name = "login_plugin_response"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): LoginServerboundLoginPluginResponsePacket {
    return new LoginServerboundLoginPluginResponsePacket({
      messageId: reader.readVarInt(),
      successful: reader.readBool(),
      data: reader.readRest(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.messageId).writeBool(this.data.successful).writeBytes(this.data.data)
  }
}
