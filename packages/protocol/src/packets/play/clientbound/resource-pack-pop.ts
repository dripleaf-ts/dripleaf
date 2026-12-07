import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: string | null }

export class PlayClientboundResourcePackPopPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 81
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "resource_pack_pop"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundResourcePackPopPacket {
    return new PlayClientboundResourcePackPopPacket({ id: reader.readBool() ? reader.readUUID() : null })
  }

  write(writer: Writer): void {
    writer.writeBool(this.data.id !== null)
    if (this.data.id) writer.writeUUID(this.data.id)
  }
}
