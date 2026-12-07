import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { position: Vec3; command: string; mode: number; flags: number }

export class PlayServerboundSetCommandBlockPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 55
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "set_command_block"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSetCommandBlockPacket {
    return new PlayServerboundSetCommandBlockPacket({
      position: reader.readPosition(),
      command: reader.readString(),
      mode: reader.readVarInt(),
      flags: reader.readU8(),
    })
  }

  write(writer: Writer): void {
    writer
      .writePosition(this.data.position)
      .writeString(this.data.command)
      .writeVarInt(this.data.mode)
      .writeU8(this.data.flags)
  }
}
