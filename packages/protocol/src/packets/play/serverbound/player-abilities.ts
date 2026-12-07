import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { flying: boolean }

export class PlayServerboundPlayerAbilitiesPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 40
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "player_abilities"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundPlayerAbilitiesPacket {
    return new PlayServerboundPlayerAbilitiesPacket({ flying: (reader.readU8() & 2) !== 0 })
  }

  write(writer: Writer): void {
    writer.writeU8(this.data.flying ? 2 : 0)
  }
}
