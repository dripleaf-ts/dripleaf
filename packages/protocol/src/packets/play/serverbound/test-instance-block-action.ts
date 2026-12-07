import { Reader, Vec3, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  position: Vec3
  action: number
  test: number | null
  size: { x: number; y: number; z: number }
  rotation: number
  ignoreEntities: boolean
  status: number
  errorMessage: ChatComponent | null
}

export class PlayServerboundTestInstanceBlockActionPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 65
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "test_instance_block_action"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundTestInstanceBlockActionPacket {
    return new PlayServerboundTestInstanceBlockActionPacket({
      position: reader.readPosition(),
      action: reader.readVarInt(),
      test: reader.readBool() ? reader.readVarInt() : null,
      size: { x: reader.readVarInt(), y: reader.readVarInt(), z: reader.readVarInt() },
      rotation: reader.readVarInt(),
      ignoreEntities: reader.readBool(),
      status: reader.readVarInt(),
      errorMessage: reader.readBool() ? readChat(reader) : null,
    })
  }

  write(writer: Writer): void {
    writer.writePosition(this.data.position).writeVarInt(this.data.action)
    writer.writeBool(this.data.test !== null)
    if (this.data.test !== null) writer.writeVarInt(this.data.test)
    writer.writeVarInt(this.data.size.x).writeVarInt(this.data.size.y).writeVarInt(this.data.size.z)
    writer.writeVarInt(this.data.rotation).writeBool(this.data.ignoreEntities).writeVarInt(this.data.status)
    writer.writeBool(this.data.errorMessage !== null)
    if (this.data.errorMessage !== null) writeChat(writer, this.data.errorMessage)
  }
}
