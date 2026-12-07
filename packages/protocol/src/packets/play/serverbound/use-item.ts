import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { hand: number; sequence: number; yaw: number; pitch: number }

export class PlayServerboundUseItemPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 67
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "use_item"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundUseItemPacket {
    return new PlayServerboundUseItemPacket({
      hand: reader.readVarInt(),
      sequence: reader.readVarInt(),
      yaw: reader.readF32(),
      pitch: reader.readF32(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.hand).writeVarInt(this.data.sequence).writeF32(this.data.yaw).writeF32(this.data.pitch)
  }
}
