import { PositionUpdate, Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = PositionUpdate

export class PlayClientboundPlayerPositionPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 73
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "player_position"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPlayerPositionPacket {
    return new PlayClientboundPlayerPositionPacket(
      new PositionUpdate(
        reader.readVarInt(),
        reader.readF64(),
        reader.readF64(),
        reader.readF64(),
        reader.readF64(),
        reader.readF64(),
        reader.readF64(),
        reader.readF32(),
        reader.readF32(),
        reader.readU32(),
      ),
    )
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.teleportId).writeF64(this.data.x).writeF64(this.data.y).writeF64(this.data.z)
    writer
      .writeF64(this.data.dx)
      .writeF64(this.data.dy)
      .writeF64(this.data.dz)
      .writeF32(this.data.yaw)
      .writeF32(this.data.pitch)
      .writeU32(this.data.flags)
  }
}
