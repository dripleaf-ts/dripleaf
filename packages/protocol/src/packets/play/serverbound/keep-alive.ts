import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: bigint }

export class PlayServerboundKeepAlivePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 28
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "keep_alive"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundKeepAlivePacket {
    return new PlayServerboundKeepAlivePacket({ id: reader.readU64() })
  }

  write(writer: Writer): void {
    writer.writeU64(this.data.id)
  }
}
