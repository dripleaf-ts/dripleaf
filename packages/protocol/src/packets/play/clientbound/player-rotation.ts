import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { yaw: number; relativeYaw: boolean; pitch: number; relativePitch: boolean }

export class PlayClientboundPlayerRotationPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 74
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "player_rotation"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPlayerRotationPacket {
    return new PlayClientboundPlayerRotationPacket({
      yaw: reader.readF32(),
      relativeYaw: reader.readBool(),
      pitch: reader.readF32(),
      relativePitch: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeF32(this.data.yaw)
      .writeBool(this.data.relativeYaw)
      .writeF32(this.data.pitch)
      .writeBool(this.data.relativePitch)
  }
}
