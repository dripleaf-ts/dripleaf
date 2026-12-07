import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  hand: number
  location: Vec3
  direction: number
  cursorX: number
  cursorY: number
  cursorZ: number
  insideBlock: boolean
  worldBorderHit: boolean
  sequence: number
}

export class PlayServerboundUseItemOnPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 66
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "use_item_on"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundUseItemOnPacket {
    return new PlayServerboundUseItemOnPacket({
      hand: reader.readVarInt(),
      location: reader.readPosition(),
      direction: reader.readVarInt(),
      cursorX: reader.readF32(),
      cursorY: reader.readF32(),
      cursorZ: reader.readF32(),
      insideBlock: reader.readBool(),
      worldBorderHit: reader.readBool(),
      sequence: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.hand).writePosition(this.data.location).writeVarInt(this.data.direction)
    writer.writeF32(this.data.cursorX).writeF32(this.data.cursorY).writeF32(this.data.cursorZ)
    writer.writeBool(this.data.insideBlock).writeBool(this.data.worldBorderHit).writeVarInt(this.data.sequence)
  }
}
