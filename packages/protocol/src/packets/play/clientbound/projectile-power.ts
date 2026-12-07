import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; power: number }

export class PlayClientboundProjectilePowerPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 138
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "projectile_power"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundProjectilePowerPacket {
    return new PlayClientboundProjectilePowerPacket({ entityId: reader.readVarInt(), power: reader.readF64() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeF64(this.data.power)
  }
}
