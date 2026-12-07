import { Reader, Writer, readAnonymousNbt, writeAnonymousNbt, type NbtValue } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: number; tag: NbtValue | null }

export class ConfigurationClientboundShowDialogPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 19
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "show_dialog"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundShowDialogPacket {
    const id = reader.readVarInt()
    return new ConfigurationClientboundShowDialogPacket({ id, tag: id === 0 ? readAnonymousNbt(reader) : null })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.id)
    if (this.data.id === 0 && this.data.tag) writeAnonymousNbt(writer, this.data.tag)
  }
}
