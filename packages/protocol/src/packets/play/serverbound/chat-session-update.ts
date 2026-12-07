import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { sessionId: string; expiresAt: bigint; key: Uint8Array; keySignature: Uint8Array }

export class PlayServerboundChatSessionUpdatePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 10
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "chat_session_update"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundChatSessionUpdatePacket {
    return new PlayServerboundChatSessionUpdatePacket({
      sessionId: reader.readUUID(),
      expiresAt: reader.readU64(),
      key: reader.readByteArray(),
      keySignature: reader.readByteArray(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeUUID(this.data.sessionId)
      .writeU64(this.data.expiresAt)
      .writeByteArray(this.data.key)
      .writeByteArray(this.data.keySignature)
  }
}
