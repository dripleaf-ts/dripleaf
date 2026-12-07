import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { key: string; payload: Uint8Array | null }

export class ConfigurationServerboundCookieResponsePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 1
  static readonly state = "configuration" as const
  static readonly direction = "toServer" as const
  static readonly name = "cookie_response"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationServerboundCookieResponsePacket {
    return new ConfigurationServerboundCookieResponsePacket({
      key: reader.readString(),
      payload: reader.readBool() ? reader.readByteArray() : null,
    })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.key).writeBool(this.data.payload !== null)
    if (this.data.payload) writer.writeByteArray(this.data.payload)
  }
}
