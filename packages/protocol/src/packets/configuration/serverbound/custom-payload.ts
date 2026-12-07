import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { identifier: string; data: Uint8Array }

export class ConfigurationServerboundCustomPayloadPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 2
  static readonly state = "configuration" as const
  static readonly direction = "toServer" as const
  static readonly name = "custom_payload"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationServerboundCustomPayloadPacket {
    return new ConfigurationServerboundCustomPayloadPacket({ identifier: reader.readString(), data: reader.readRest() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.identifier).writeBytes(this.data.data)
  }
}
