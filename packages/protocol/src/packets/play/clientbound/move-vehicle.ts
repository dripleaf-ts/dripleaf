import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { position: Vec3; yaw: number; pitch: number }

export class PlayClientboundMoveVehiclePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 58
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "move_vehicle"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundMoveVehiclePacket {
    return new PlayClientboundMoveVehiclePacket({
      position: { x: reader.readF64(), y: reader.readF64(), z: reader.readF64() },
      yaw: reader.readF32(),
      pitch: reader.readF32(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeF64(this.data.position.x)
      .writeF64(this.data.position.y)
      .writeF64(this.data.position.z)
      .writeF32(this.data.yaw)
      .writeF32(this.data.pitch)
  }
}
