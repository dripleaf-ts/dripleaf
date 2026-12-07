import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { x: number; y: number; z: number; flags: number }

export class PlayServerboundMovePlayerPosPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 30
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "move_player_pos"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundMovePlayerPosPacket {
    return new PlayServerboundMovePlayerPosPacket({
      x: reader.readF64(),
      y: reader.readF64(),
      z: reader.readF64(),
      flags: reader.readU8(),
    })
  }

  write(writer: Writer): void {
    writer.writeF64(this.data.x).writeF64(this.data.y).writeF64(this.data.z).writeU8(this.data.flags)
  }
}
