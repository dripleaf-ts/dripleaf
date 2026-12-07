import { Reader, Vec3, Writer, readLpVec3, writeLpVec3 } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; hand: number; location: Vec3; sneaking: boolean }

export class PlayServerboundInteractPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 26
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "interact"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundInteractPacket {
    return new PlayServerboundInteractPacket({
      entityId: reader.readVarInt(),
      hand: reader.readVarInt(),
      location: readLpVec3(reader),
      sneaking: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeVarInt(this.data.hand)
    writeLpVec3(writer, this.data.location)
    writer.writeBool(this.data.sneaking)
  }
}
