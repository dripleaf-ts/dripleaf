import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: number; signature: Uint8Array | null }

export class PlayClientboundDeleteChatPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 31
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "delete_chat"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundDeleteChatPacket {
    const packed = reader.readVarInt()
    if (packed === 0) return new PlayClientboundDeleteChatPacket({ id: 0, signature: reader.readBytes(256) })
    return new PlayClientboundDeleteChatPacket({ id: packed - 1, signature: null })
  }

  write(writer: Writer): void {
    if (this.data.signature) writer.writeVarInt(0).writeBytes(this.data.signature)
    else writer.writeVarInt(this.data.id + 1)
  }
}
