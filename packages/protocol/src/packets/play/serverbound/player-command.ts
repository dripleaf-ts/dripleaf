import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; actionId: number; jumpBoost: number }

export class PlayServerboundPlayerCommandPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 42
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "player_command"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundPlayerCommandPacket {
    return new PlayServerboundPlayerCommandPacket({
      entityId: reader.readVarInt(),
      actionId: reader.readVarInt(),
      jumpBoost: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeVarInt(this.data.actionId).writeVarInt(this.data.jumpBoost)
  }
}
