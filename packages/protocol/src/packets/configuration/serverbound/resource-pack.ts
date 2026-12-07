import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: string; action: number }

export class ConfigurationServerboundResourcePackPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 6
  static readonly state = "configuration" as const
  static readonly direction = "toServer" as const
  static readonly name = "resource_pack"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationServerboundResourcePackPacket {
    return new ConfigurationServerboundResourcePackPacket({ id: reader.readUUID(), action: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeUUID(this.data.id).writeVarInt(this.data.action)
  }
}
