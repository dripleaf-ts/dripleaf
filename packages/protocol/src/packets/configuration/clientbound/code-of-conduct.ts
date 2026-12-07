import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { codeOfConduct: string }

export class ConfigurationClientboundCodeOfConductPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 20
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "code_of_conduct"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundCodeOfConductPacket {
    return new ConfigurationClientboundCodeOfConductPacket({ codeOfConduct: reader.readString() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.codeOfConduct)
  }
}
