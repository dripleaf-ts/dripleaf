import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: number }

export class ConfigurationServerboundPongPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 5
  static readonly state = "configuration" as const
  static readonly direction = "toServer" as const
  static readonly name = "pong"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationServerboundPongPacket {
    return new ConfigurationServerboundPongPacket({ id: reader.readI32() })
  }

  write(writer: Writer): void {
    writer.writeI32(this.data.id)
  }
}
