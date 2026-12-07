import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class PlayClientboundPlayerCombatEnterPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 68
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "player_combat_enter"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): PlayClientboundPlayerCombatEnterPacket {
    return new PlayClientboundPlayerCombatEnterPacket(undefined)
  }

  write(_writer: Writer): void {}
}
