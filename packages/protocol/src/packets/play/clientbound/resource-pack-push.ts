import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: string; url: string; hash: string; required: boolean; prompt: ChatComponent | null }

export class PlayClientboundResourcePackPushPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 82
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "resource_pack_push"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundResourcePackPushPacket {
    return new PlayClientboundResourcePackPushPacket({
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
