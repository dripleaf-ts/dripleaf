import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { tickRate: number; frozen: boolean }

export class PlayClientboundTickingStatePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 130
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "ticking_state"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundTickingStatePacket {
    return new PlayClientboundTickingStatePacket({ tickRate: reader.readF32(), frozen: reader.readBool() })
  }

  write(writer: Writer): void {
    writer.writeF32(this.data.tickRate).writeBool(this.data.frozen)
  }
}
