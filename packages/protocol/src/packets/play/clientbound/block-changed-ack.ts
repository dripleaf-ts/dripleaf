import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { sequence: number }

export class PlayClientboundBlockChangedAckPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 4
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "block_changed_ack"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundBlockChangedAckPacket {
    return new PlayClientboundBlockChangedAckPacket({ sequence: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.sequence)
  }
}
