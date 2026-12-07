import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { hand: number }

export class PlayClientboundOpenBookPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 59
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "open_book"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundOpenBookPacket {
    return new PlayClientboundOpenBookPacket({ hand: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.hand)
  }
}
