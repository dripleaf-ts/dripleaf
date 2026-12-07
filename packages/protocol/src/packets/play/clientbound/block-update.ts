import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { position: Vec3; stateId: number }

export class PlayClientboundBlockUpdatePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 8
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "block_update"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundBlockUpdatePacket {
    return new PlayClientboundBlockUpdatePacket({ position: reader.readPosition(), stateId: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writePosition(this.data.position).writeVarInt(this.data.stateId)
  }
}
