import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { containerId: number }

export class PlayClientboundContainerClosePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 17
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "container_close"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundContainerClosePacket {
    return new PlayClientboundContainerClosePacket({ containerId: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.containerId)
  }
}
