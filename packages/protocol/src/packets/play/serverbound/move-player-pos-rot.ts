import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { x: number; y: number; z: number; yaw: number; pitch: number; flags: number }

export class PlayServerboundMovePlayerPosRotPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 31
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "move_player_pos_rot"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundMovePlayerPosRotPacket {
    return new PlayServerboundMovePlayerPosRotPacket({
      x: reader.readF64(),
      y: reader.readF64(),
      z: reader.readF64(),
      yaw: reader.readF32(),
      pitch: reader.readF32(),
      flags: reader.readU8(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeF64(this.data.x)
      .writeF64(this.data.y)
      .writeF64(this.data.z)
      .writeF32(this.data.yaw)
      .writeF32(this.data.pitch)
      .writeU8(this.data.flags)
  }
}
