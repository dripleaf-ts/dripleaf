import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { health: number; food: number; saturation: number }

export class PlayClientboundSetHealthPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 106
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_health"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetHealthPacket {
    return new PlayClientboundSetHealthPacket({
      health: reader.readF32(),
      food: reader.readVarInt(),
      saturation: reader.readF32(),
    })
  }

  write(writer: Writer): void {
    writer.writeF32(this.data.health).writeVarInt(this.data.food).writeF32(this.data.saturation)
  }
}
