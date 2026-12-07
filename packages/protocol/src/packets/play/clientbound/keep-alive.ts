import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: bigint }

export class PlayClientboundKeepAlivePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 45
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "keep_alive"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundKeepAlivePacket {
    return new PlayClientboundKeepAlivePacket({ id: reader.readU64() })
  }

  write(writer: Writer): void {
    writer.writeU64(this.data.id)
  }
}
