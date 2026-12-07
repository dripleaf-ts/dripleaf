import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { teleportId: number; x: number; y: number; z: number; yaw: number; pitch: number }

export class PlayServerboundAcceptTeleportationPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 0
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "accept_teleportation"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundAcceptTeleportationPacket {
    return new PlayServerboundAcceptTeleportationPacket({
      teleportId: reader.readVarInt(),
      x: reader.readF64(),
      y: reader.readF64(),
      z: reader.readF64(),
      yaw: reader.readF32(),
      pitch: reader.readF32(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeVarInt(this.data.teleportId)
      .writeF64(this.data.x)
      .writeF64(this.data.y)
      .writeF64(this.data.z)
      .writeF32(this.data.yaw)
      .writeF32(this.data.pitch)
  }
}
