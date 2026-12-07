import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  fromAnchor: number
  position: Vec3
  entity: { id: number; toAnchor: number } | null
}

export class PlayClientboundPlayerLookAtPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 72
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "player_look_at"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPlayerLookAtPacket {
    const fromAnchor = reader.readVarInt()
    const position = { x: reader.readF64(), y: reader.readF64(), z: reader.readF64() }
    const entity = reader.readBool() ? { id: reader.readVarInt(), toAnchor: reader.readVarInt() } : null
    return new PlayClientboundPlayerLookAtPacket({ fromAnchor, position, entity })
  }

  write(writer: Writer): void {
    writer
      .writeVarInt(this.data.fromAnchor)
      .writeF64(this.data.position.x)
      .writeF64(this.data.position.y)
      .writeF64(this.data.position.z)
    writer.writeBool(this.data.entity !== null)
    if (this.data.entity) writer.writeVarInt(this.data.entity.id).writeVarInt(this.data.entity.toAnchor)
  }
}
