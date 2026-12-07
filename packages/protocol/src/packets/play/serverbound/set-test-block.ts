import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { position: Vec3; mode: number; message: string }

export class PlayServerboundSetTestBlockPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 61
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "set_test_block"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSetTestBlockPacket {
    return new PlayServerboundSetTestBlockPacket({
      position: reader.readPosition(),
      mode: reader.readVarInt(),
      message: reader.readString(),
    })
  }

  write(writer: Writer): void {
    writer.writePosition(this.data.position).writeVarInt(this.data.mode).writeString(this.data.message)
  }
}
