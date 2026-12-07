import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { progress: number; level: number; total: number }

export class PlayClientboundSetExperiencePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 105
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_experience"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetExperiencePacket {
    return new PlayClientboundSetExperiencePacket({
      progress: reader.readF32(),
      level: reader.readVarInt(),
      total: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer.writeF32(this.data.progress).writeVarInt(this.data.level).writeVarInt(this.data.total)
  }
}
