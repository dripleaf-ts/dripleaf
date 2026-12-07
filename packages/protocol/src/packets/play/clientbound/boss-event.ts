import { Reader, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  id: string
  operation: number
  name?: ChatComponent
  progress?: number
  color?: number
  overlay?: number
  properties?: number
}

export class PlayClientboundBossEventPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 9
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "boss_event"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundBossEventPacket {
    const id = reader.readUUID()
    const operation = reader.readVarInt()
    if (operation === 0) {
      return new PlayClientboundBossEventPacket({
        id,
        operation,
        name: readChat(reader),
        progress: reader.readF32(),
        color: reader.readVarInt(),
        overlay: reader.readVarInt(),
        properties: reader.readU8(),
      })
    }
    if (operation === 2) return new PlayClientboundBossEventPacket({ id, operation, progress: reader.readF32() })
    if (operation === 3)
      return new PlayClientboundBossEventPacket({
        id,
        operation,
        name: readChat(reader),
      })
    if (operation === 4)
      return new PlayClientboundBossEventPacket({
        id,
        operation,
        color: reader.readVarInt(),
        overlay: reader.readVarInt(),
      })
    if (operation === 5) return new PlayClientboundBossEventPacket({ id, operation, properties: reader.readU8() })
    return new PlayClientboundBossEventPacket({ id, operation })
  }

  write(writer: Writer): void {
    writer.writeUUID(this.data.id).writeVarInt(this.data.operation)
    if (this.data.operation === 0) {
      writeChat(writer, this.data.name ?? "")
      writer
        .writeF32(this.data.progress ?? 0)
        .writeVarInt(this.data.color ?? 0)
        .writeVarInt(this.data.overlay ?? 0)
        .writeU8(this.data.properties ?? 0)
    } else if (this.data.operation === 2) writer.writeF32(this.data.progress ?? 0)
    else if (this.data.operation === 3) writeChat(writer, this.data.name ?? "")
    else if (this.data.operation === 4) writer.writeVarInt(this.data.color ?? 0).writeVarInt(this.data.overlay ?? 0)
    else if (this.data.operation === 5) writer.writeU8(this.data.properties ?? 0)
  }
}
