import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  message: string
  timestamp: bigint
  salt: bigint
  signature: Uint8Array | null
  offset?: number
  acknowledged?: Uint8Array
  checksum?: number
}

export class PlayServerboundChatPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 9
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "chat"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundChatPacket {
    return new PlayServerboundChatPacket({
      message: reader.readString(256),
      timestamp: reader.readU64(),
      salt: reader.readU64(),
      signature: reader.readBool() ? reader.readBytes(256) : null,
      offset: reader.readVarInt(),
      acknowledged: reader.readBytes(3),
      checksum: reader.readU8(),
    })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.message).writeU64(this.data.timestamp).writeU64(this.data.salt)
    writer.writeBool(!!this.data.signature)
    if (this.data.signature) writer.writeBytes(this.data.signature)
    writer.writeVarInt(this.data.offset ?? 0)
    writer.writeBytes(this.data.acknowledged ?? new Uint8Array(3))
    writer.writeU8(this.data.checksum ?? 0)
  }
}
