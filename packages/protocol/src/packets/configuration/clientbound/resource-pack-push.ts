import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: string; url: string; hash: string; required: boolean; prompt: ChatComponent | null }

export class ConfigurationClientboundResourcePackPushPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 9
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "resource_pack_push"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundResourcePackPushPacket {
    return new ConfigurationClientboundResourcePackPushPacket({
      id: reader.readUUID(),
      url: reader.readString(),
      hash: reader.readString(),
      required: reader.readBool(),
      prompt: reader.readBool() ? readChat(reader) : null,
    })
  }

  write(writer: Writer): void {
    writer.writeUUID(this.data.id).writeString(this.data.url).writeString(this.data.hash).writeBool(this.data.required)
    writer.writeBool(this.data.prompt !== null)
    if (this.data.prompt !== null) writeChat(writer, this.data.prompt)
  }
}
