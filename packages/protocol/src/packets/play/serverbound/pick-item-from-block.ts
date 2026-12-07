import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { position: Vec3; includeData: boolean }

export class PlayServerboundPickItemFromBlockPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 36
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "pick_item_from_block"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundPickItemFromBlockPacket {
    return new PlayServerboundPickItemFromBlockPacket({
      position: reader.readPosition(),
      includeData: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writePosition(this.data.position).writeBool(this.data.includeData)
  }
}
