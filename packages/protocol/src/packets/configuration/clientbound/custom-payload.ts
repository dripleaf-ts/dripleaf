import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { identifier: string; data: Uint8Array }

export class ConfigurationClientboundCustomPayloadPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 1
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "custom_payload"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundCustomPayloadPacket {
    return new ConfigurationClientboundCustomPayloadPacket({ identifier: reader.readString(), data: reader.readRest() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.identifier).writeBytes(this.data.data)
  }
}
