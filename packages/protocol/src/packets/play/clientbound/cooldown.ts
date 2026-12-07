import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { group: string; duration: number }

export class PlayClientboundCooldownPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 22
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "cooldown"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundCooldownPacket {
    return new PlayClientboundCooldownPacket({ group: reader.readString(), duration: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.group).writeVarInt(this.data.duration)
  }
}
