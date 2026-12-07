import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { playerId: number; message: ChatComponent }

export class PlayClientboundPlayerCombatKillPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 69
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "player_combat_kill"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPlayerCombatKillPacket {
    return new PlayClientboundPlayerCombatKillPacket({ playerId: reader.readVarInt(), message: readChat(reader) })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.playerId)
    writeChat(writer, this.data.message)
  }
}
