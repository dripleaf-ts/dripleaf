import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: bigint }

export class ConfigurationClientboundKeepAlivePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 4
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "keep_alive"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundKeepAlivePacket {
    return new ConfigurationClientboundKeepAlivePacket({ id: reader.readI64() })
  }

  write(writer: Writer): void {
    writer.writeI64(this.data.id)
  }
}
