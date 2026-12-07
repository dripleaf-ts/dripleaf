import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { reason: number; value: number }

export class PlayClientboundGameEventPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 39
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "game_event"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundGameEventPacket {
    return new PlayClientboundGameEventPacket({ reason: reader.readU8(), value: reader.readF32() })
  }

  write(writer: Writer): void {
    writer.writeU8(this.data.reason).writeF32(this.data.value)
  }
}
