import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { position: Vec3; blockState: number }

export class PlayClientboundAddTransientBlockPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 37
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "add_transient_block"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundAddTransientBlockPacket {
    return new PlayClientboundAddTransientBlockPacket({
      position: reader.readPosition(),
      blockState: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer.writePosition(this.data.position).writeVarInt(this.data.blockState)
  }
}
