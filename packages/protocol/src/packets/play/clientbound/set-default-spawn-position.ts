import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { dimension: string; location: Vec3; yaw: number; pitch: number }

export class PlayClientboundSetDefaultSpawnPositionPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 99
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_default_spawn_position"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetDefaultSpawnPositionPacket {
    return new PlayClientboundSetDefaultSpawnPositionPacket({
      dimension: reader.readString(),
      location: reader.readPosition(),
      yaw: reader.readF32(),
      pitch: reader.readF32(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeString(this.data.dimension)
      .writePosition(this.data.location)
      .writeF32(this.data.yaw)
      .writeF32(this.data.pitch)
  }
}
