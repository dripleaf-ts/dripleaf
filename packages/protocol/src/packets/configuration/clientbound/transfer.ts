import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { host: string; port: number }

export class ConfigurationClientboundTransferPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 12
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "transfer"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundTransferPacket {
    return new ConfigurationClientboundTransferPacket({ host: reader.readString(), port: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.host).writeVarInt(this.data.port)
  }
}
