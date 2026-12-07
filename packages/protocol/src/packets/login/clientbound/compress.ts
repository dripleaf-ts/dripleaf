import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { threshold: number }

export class LoginClientboundCompressPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 3
  static readonly state = "login" as const
  static readonly direction = "toClient" as const
  static readonly name = "compress"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): LoginClientboundCompressPacket {
    // threshold is a signed VarInt on the wire: -1 disables compression
    return new LoginClientboundCompressPacket({ threshold: reader.readVarIntSigned() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.threshold)
  }
}
