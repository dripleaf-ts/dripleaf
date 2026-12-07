import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: number }

export class ConfigurationClientboundPingPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 5
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "ping"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundPingPacket {
    return new ConfigurationClientboundPingPacket({ id: reader.readI32() })
  }

  write(writer: Writer): void {
    writer.writeI32(this.data.id)
  }
}
