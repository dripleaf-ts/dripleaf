import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { status: number; location: Vec3; face: number; sequence: number }

export class PlayServerboundPlayerActionPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 41
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "player_action"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundPlayerActionPacket {
    return new PlayServerboundPlayerActionPacket({
      status: reader.readVarInt(),
      location: reader.readPosition(),
      face: reader.readI8(),
      sequence: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeVarInt(this.data.status)
      .writePosition(this.data.location)
      .writeI8(this.data.face)
      .writeVarInt(this.data.sequence)
  }
}
