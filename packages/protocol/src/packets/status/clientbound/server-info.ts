import { Reader, Writer, toChatComponent, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  version: { name: string; protocol: number }
  players: { max: number; online: number; sample?: { name: string; id: string }[] }
  description: ChatComponent
  favicon?: string
}

export class StatusClientboundServerInfoPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 0
  static readonly state = "status" as const
  static readonly direction = "toClient" as const
  static readonly name = "server_info"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): StatusClientboundServerInfoPacket {
    const raw = JSON.parse(reader.readString(32767))
    return new StatusClientboundServerInfoPacket({ ...raw, description: toChatComponent(raw.description) })
  }

  write(writer: Writer): void {
    writer.writeString(JSON.stringify(this.data))
  }
}
