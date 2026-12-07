import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { key: string; payload: Uint8Array }

export class PlayClientboundStoreCookiePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 122
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "store_cookie"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundStoreCookiePacket {
    return new PlayClientboundStoreCookiePacket({ key: reader.readString(), payload: reader.readByteArray() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.key).writeByteArray(this.data.payload)
  }
}
