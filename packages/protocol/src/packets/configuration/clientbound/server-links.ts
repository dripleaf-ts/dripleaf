import { Reader, Writer, readArray, readChat, writeArray, writeChat, type ServerLink } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { links: ServerLink[] }

export class ConfigurationClientboundServerLinksPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 17
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "server_links"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundServerLinksPacket {
    return new ConfigurationClientboundServerLinksPacket({
      links: readArray(reader, (rr) => {
        const kind = rr.readVarInt()
        if (kind === 0) return { kind, text: readChat(rr), known: 0, link: rr.readString() }
        return { kind, text: null, known: rr.readVarInt(), link: rr.readString() }
      }),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.links, (ww, link) => {
      ww.writeVarInt(link.kind)
      if (link.kind === 0) writeChat(ww, link.text ?? "")
      else ww.writeVarInt(link.known)
      ww.writeString(link.link)
    })
  }
}
