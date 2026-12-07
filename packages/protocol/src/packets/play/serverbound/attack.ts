import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number }

export class PlayServerboundAttackPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 1
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "attack"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundAttackPacket {
    return new PlayServerboundAttackPacket({ entityId: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId)
  }
}
