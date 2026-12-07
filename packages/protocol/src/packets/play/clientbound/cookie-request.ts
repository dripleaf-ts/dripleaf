import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { key: string }

export class PlayClientboundCookieRequestPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 21
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "cookie_request"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundCookieRequestPacket {
    return new PlayClientboundCookieRequestPacket({ key: reader.readString() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.key)
  }
}
