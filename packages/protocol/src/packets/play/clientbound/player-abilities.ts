import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { flags: number; flyingSpeed: number; walkingSpeed: number }

export class PlayClientboundPlayerAbilitiesPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 65
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "player_abilities"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPlayerAbilitiesPacket {
    return new PlayClientboundPlayerAbilitiesPacket({
      flags: reader.readI8(),
      flyingSpeed: reader.readF32(),
      walkingSpeed: reader.readF32(),
    })
  }

  write(writer: Writer): void {
    writer.writeI8(this.data.flags).writeF32(this.data.flyingSpeed).writeF32(this.data.walkingSpeed)
  }
}
