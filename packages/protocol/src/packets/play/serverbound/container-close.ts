import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { containerId: number }

export class PlayServerboundContainerClosePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 19
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "container_close"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundContainerClosePacket {
    return new PlayServerboundContainerClosePacket({ containerId: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.containerId)
  }
}
