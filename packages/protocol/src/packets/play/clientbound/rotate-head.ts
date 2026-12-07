import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; headYaw: number }

export class PlayClientboundRotateHeadPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 85
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "rotate_head"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundRotateHeadPacket {
    return new PlayClientboundRotateHeadPacket({ entityId: reader.readVarInt(), headYaw: reader.readI8() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeI8(this.data.headYaw)
  }
}
