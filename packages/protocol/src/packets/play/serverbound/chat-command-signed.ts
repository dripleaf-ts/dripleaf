import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  command: string
  timestamp: bigint
  salt: bigint
  signatures: { name: string; signature: Uint8Array }[]
  lastSeenOffset: number
  lastSeenBits: Uint8Array
  lastSeenChecksum: number
}

export class PlayServerboundChatCommandSignedPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 8
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "chat_command_signed"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundChatCommandSignedPacket {
    return new PlayServerboundChatCommandSignedPacket({
      command: reader.readString(),
      timestamp: reader.readU64(),
      salt: reader.readU64(),
      signatures: readArray(reader, (rr) => ({ name: rr.readString(), signature: rr.readBytes(256) })),
      lastSeenOffset: reader.readVarInt(),
      lastSeenBits: reader.readBytes(3),
      lastSeenChecksum: reader.readU8(),
    })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.command).writeU64(this.data.timestamp).writeU64(this.data.salt)
    writeArray(writer, this.data.signatures, (ww, signature) =>
      ww.writeString(signature.name).writeBytes(signature.signature),
    )
    writer.writeVarInt(this.data.lastSeenOffset).writeBytes(this.data.lastSeenBits).writeU8(this.data.lastSeenChecksum)
  }
}
