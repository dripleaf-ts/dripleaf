import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { position: Vec3; lines: string[]; slot: number }

export class PlayServerboundSignUpdatePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 62
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "sign_update"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSignUpdatePacket {
    return new PlayServerboundSignUpdatePacket({
      position: reader.readPosition(),
      lines: [reader.readString(), reader.readString(), reader.readString(), reader.readString()],
      slot: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer.writePosition(this.data.position)
    for (let i = 0; i < 4; i++) writer.writeString(this.data.lines[i] ?? "")
    writer.writeVarInt(this.data.slot)
  }
}
