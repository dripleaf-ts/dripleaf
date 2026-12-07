import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { position: Vec3; actionId: number; actionParameter: number; block: number }

export class PlayClientboundBlockEventPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 7
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "block_event"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundBlockEventPacket {
    return new PlayClientboundBlockEventPacket({
      position: reader.readPosition(),
      actionId: reader.readU8(),
      actionParameter: reader.readU8(),
      block: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer
      .writePosition(this.data.position)
      .writeU8(this.data.actionId)
      .writeU8(this.data.actionParameter)
      .writeVarInt(this.data.block)
  }
}
