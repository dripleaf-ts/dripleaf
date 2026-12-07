import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { yaw: number; pitch: number; flags: number }

export class PlayServerboundMovePlayerRotPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 32
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "move_player_rot"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundMovePlayerRotPacket {
    return new PlayServerboundMovePlayerRotPacket({
      yaw: reader.readF32(),
      pitch: reader.readF32(),
      flags: reader.readU8(),
    })
  }

  write(writer: Writer): void {
    writer.writeF32(this.data.yaw).writeF32(this.data.pitch).writeU8(this.data.flags)
  }
}
