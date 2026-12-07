import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; effect: number }

export class PlayClientboundRemoveMobEffectPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 79
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "remove_mob_effect"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundRemoveMobEffectPacket {
    return new PlayClientboundRemoveMobEffectPacket({ entityId: reader.readVarInt(), effect: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeVarInt(this.data.effect)
  }
}
