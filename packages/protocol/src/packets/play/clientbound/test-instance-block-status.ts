import { Reader, Vec3, Writer, readChat, writeChat, type ChatComponent } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { status: ChatComponent; size: Vec3 | null }

export class PlayClientboundTestInstanceBlockStatusPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 129
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "test_instance_block_status"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundTestInstanceBlockStatusPacket {
    return new PlayClientboundTestInstanceBlockStatusPacket({
      status: readChat(reader),
      size: reader.readBool() ? { x: reader.readF64(), y: reader.readF64(), z: reader.readF64() } : null,
    })
  }

  write(writer: Writer): void {
    writeChat(writer, this.data.status)
    writer.writeBool(this.data.size !== null)
    if (this.data.size) writer.writeF64(this.data.size.x).writeF64(this.data.size.y).writeF64(this.data.size.z)
  }
}
