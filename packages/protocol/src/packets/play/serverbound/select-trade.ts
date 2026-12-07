import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { item: number }

export class PlayServerboundSelectTradePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 52
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "select_trade"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSelectTradePacket {
    return new PlayServerboundSelectTradePacket({ item: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.item)
  }
}
