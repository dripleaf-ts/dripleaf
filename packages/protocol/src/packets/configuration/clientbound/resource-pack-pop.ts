import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: string | null }

export class ConfigurationClientboundResourcePackPopPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 8
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "resource_pack_pop"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundResourcePackPopPacket {
    return new ConfigurationClientboundResourcePackPopPacket({ id: reader.readBool() ? reader.readUUID() : null })
  }

  write(writer: Writer): void {
    writer.writeBool(this.data.id !== null)
    if (this.data.id) writer.writeUUID(this.data.id)
  }
}
