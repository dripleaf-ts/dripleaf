import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; hand: number; animationKind: number; duration: number }

export class PlayClientboundSwingAnimationPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 123
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "swing_animation"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSwingAnimationPacket {
    return new PlayClientboundSwingAnimationPacket({
      entityId: reader.readVarInt(),
      hand: reader.readVarInt(),
      animationKind: reader.readVarInt(),
      duration: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeVarInt(this.data.entityId)
      .writeVarInt(this.data.hand)
      .writeVarInt(this.data.animationKind)
      .writeVarInt(this.data.duration)
  }
}
