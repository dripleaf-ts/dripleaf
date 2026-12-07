import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; yaw: number }

export class PlayClientboundHurtAnimationPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 43
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "hurt_animation"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundHurtAnimationPacket {
    return new PlayClientboundHurtAnimationPacket({ entityId: reader.readVarInt(), yaw: reader.readF32() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeF32(this.data.yaw)
  }
}
