import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { steps: number }

export class PlayClientboundTickingStepPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 131
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "ticking_step"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundTickingStepPacket {
    return new PlayClientboundTickingStepPacket({ steps: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.steps)
  }
}
