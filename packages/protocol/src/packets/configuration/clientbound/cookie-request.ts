import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { key: string }

export class ConfigurationClientboundCookieRequestPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 0
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "cookie_request"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundCookieRequestPacket {
    return new ConfigurationClientboundCookieRequestPacket({ key: reader.readString() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.key)
  }
}
