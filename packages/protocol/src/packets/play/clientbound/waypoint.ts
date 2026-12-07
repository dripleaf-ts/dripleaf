import { Reader, Writer, type Waypoint } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = Waypoint

export class PlayClientboundWaypointPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 141
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "waypoint"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundWaypointPacket {
    const operation = reader.readVarInt()
    const identifierKind = reader.readVarInt()
    const identifier = identifierKind === 1 ? reader.readUUID() : reader.readString()
    const style = reader.readString()
    const color = reader.readBool() ? { r: reader.readU8(), g: reader.readU8(), b: reader.readU8() } : null
    const dataKind = reader.readVarInt()
    let x = 0
    let y = 0
    let z = 0
    let chunkX = 0
    let chunkZ = 0
    let angle = 0
    if (dataKind === 1) {
      x = reader.readVarIntSigned()
      y = reader.readVarIntSigned()
      z = reader.readVarIntSigned()
    } else if (dataKind === 2) {
      chunkX = reader.readVarIntSigned()
      chunkZ = reader.readVarIntSigned()
    } else if (dataKind === 3) angle = reader.readF32()
    return new PlayClientboundWaypointPacket({
      operation,
      identifierKind,
      identifier,
      style,
      color,
      dataKind,
      x,
      y,
      z,
      chunkX,
      chunkZ,
      angle,
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.operation).writeVarInt(this.data.identifierKind)
    if (this.data.identifierKind === 1) writer.writeUUID(this.data.identifier)
    else writer.writeString(this.data.identifier)
    writer.writeString(this.data.style)
    writer.writeBool(this.data.color !== null)
    if (this.data.color) writer.writeU8(this.data.color.r).writeU8(this.data.color.g).writeU8(this.data.color.b)
    writer.writeVarInt(this.data.dataKind)
    if (this.data.dataKind === 1) writer.writeVarInt(this.data.x).writeVarInt(this.data.y).writeVarInt(this.data.z)
    else if (this.data.dataKind === 2) writer.writeVarInt(this.data.chunkX).writeVarInt(this.data.chunkZ)
    else if (this.data.dataKind === 3) writer.writeF32(this.data.angle)
  }
}
