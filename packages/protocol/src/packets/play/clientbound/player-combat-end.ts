import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { duration: number }

export class PlayClientboundPlayerCombatEndPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 67
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "player_combat_end"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPlayerCombatEndPacket {
    return new PlayClientboundPlayerCombatEndPacket({ duration: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.duration)
  }
}
