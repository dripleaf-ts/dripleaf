import { Reader, Writer, readAnonymousNbt, writeAnonymousNbt, type NbtValue } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { transactionId: number; nbt: NbtValue }

export class PlayClientboundTagQueryPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 126
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "tag_query"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundTagQueryPacket {
    return new PlayClientboundTagQueryPacket({ transactionId: reader.readVarInt(), nbt: readAnonymousNbt(reader) })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.transactionId)
    writeAnonymousNbt(writer, this.data.nbt)
  }
}
