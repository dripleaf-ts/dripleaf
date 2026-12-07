import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { key: string; payload: Uint8Array | null }

export class LoginServerboundCookieResponsePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 4
  static readonly state = "login" as const
  static readonly direction = "toServer" as const
  static readonly name = "cookie_response"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): LoginServerboundCookieResponsePacket {
    return new LoginServerboundCookieResponsePacket({
      key: reader.readString(),
      payload: reader.readBool() ? reader.readByteArray() : null,
    })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.key).writeBool(this.data.payload !== null)
    if (this.data.payload) writer.writeByteArray(this.data.payload)
  }
}
