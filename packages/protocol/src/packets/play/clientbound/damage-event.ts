import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  entityId: number
  sourceTypeId: number
  sourceCauseId: number | null
  sourceDirectId: number | null
  sourcePosition: Vec3 | null
}

export class PlayClientboundDamageEventPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 25
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "damage_event"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundDamageEventPacket {
    const entityId = reader.readVarInt()
    const sourceTypeId = reader.readVarInt()
    const cause = reader.readVarInt()
    const direct = reader.readVarInt()
    const position = reader.readBool() ? { x: reader.readF64(), y: reader.readF64(), z: reader.readF64() } : null
    return new PlayClientboundDamageEventPacket({
      entityId,
      sourceTypeId,
      sourceCauseId: cause === 0 ? null : cause - 1,
      sourceDirectId: direct === 0 ? null : direct - 1,
      sourcePosition: position,
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeVarInt(this.data.sourceTypeId)
    writer.writeVarInt(this.data.sourceCauseId === null ? 0 : this.data.sourceCauseId + 1)
    writer.writeVarInt(this.data.sourceDirectId === null ? 0 : this.data.sourceDirectId + 1)
    writer.writeBool(this.data.sourcePosition !== null)
    if (this.data.sourcePosition)
      writer
        .writeF64(this.data.sourcePosition.x)
        .writeF64(this.data.sourcePosition.y)
        .writeF64(this.data.sourcePosition.z)
  }
}
