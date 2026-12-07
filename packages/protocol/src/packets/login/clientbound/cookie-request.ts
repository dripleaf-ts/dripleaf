import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { key: string }

export class LoginClientboundCookieRequestPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 5
  static readonly state = "login" as const
  static readonly direction = "toClient" as const
  static readonly name = "cookie_request"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): LoginClientboundCookieRequestPacket {
    return new LoginClientboundCookieRequestPacket({ key: reader.readString() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.key)
  }
}
