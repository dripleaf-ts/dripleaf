import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; effect: number; amplifier: number; duration: number; flags: number }

export class PlayClientboundUpdateMobEffectPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 135
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "update_mob_effect"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundUpdateMobEffectPacket {
    return new PlayClientboundUpdateMobEffectPacket({
      entityId: reader.readVarInt(),
      effect: reader.readVarInt(),
      amplifier: reader.readVarInt(),
      duration: reader.readVarIntSigned(),
      flags: reader.readU8(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeVarInt(this.data.entityId)
      .writeVarInt(this.data.effect)
      .writeVarInt(this.data.amplifier)
      .writeVarInt(this.data.duration)
      .writeU8(this.data.flags)
  }
}
