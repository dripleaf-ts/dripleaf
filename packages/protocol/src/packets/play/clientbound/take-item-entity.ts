import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { itemId: number; playerId: number; amount: number }

export class PlayClientboundTakeItemEntityPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 127
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "take_item_entity"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundTakeItemEntityPacket {
    return new PlayClientboundTakeItemEntityPacket({
      itemId: reader.readVarInt(),
      playerId: reader.readVarInt(),
      amount: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.itemId).writeVarInt(this.data.playerId).writeVarInt(this.data.amount)
  }
}
