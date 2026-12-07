import {
  PlayerChat,
  Reader,
  Writer,
  readChat,
  writeChat,
  readArray,
  readChatTypeHolder,
  writeArray,
  writeChatTypeHolder,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = PlayerChat

export class PlayClientboundPlayerChatPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 66
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "player_chat"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPlayerChatPacket {
    const globalIndex = reader.readVarInt()
    const senderUuid = reader.readUUID()
    const index = reader.readVarInt()
    const signature = reader.readBool() ? reader.readBytes(256) : null
    const plainMessage = reader.readString(256)
    const timestamp = reader.readI64()
    const salt = reader.readI64()
    const previous = readArray(reader, (rr) => {
      const id = rr.readVarInt()
      return { id, signature: id === 0 ? rr.readBytes(256) : null }
    })
    const unsignedContent = reader.readBool() ? readChat(reader) : null
    const filterType = reader.readVarInt()
    const filterMask = filterType === 2 ? reader.readByteArray() : new Uint8Array()
    const chatType = readChatTypeHolder(reader)
    const networkName = readChat(reader)
    const targetName = reader.readBool() ? readChat(reader) : null
    return new PlayClientboundPlayerChatPacket(
      new PlayerChat(
        globalIndex,
        senderUuid,
        index,
        signature,
        plainMessage,
        timestamp,
        salt,
        chatType,
        networkName,
        unsignedContent,
        previous,
        filterType,
        filterMask,
        targetName,
      ),
    )
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.globalIndex).writeUUID(this.data.senderUuid).writeVarInt(this.data.index)
    writer.writeBool(!!this.data.signature)
    if (this.data.signature) writer.writeBytes(this.data.signature)
    writer.writeString(this.data.plainMessage).writeI64(this.data.timestamp).writeI64(this.data.salt)
    writeArray(writer, this.data.previous ?? [], (ww, previous) => {
      ww.writeVarInt(previous.id)
      if (previous.id === 0) {
        if (!previous.signature || previous.signature.length !== 256)
          throw new RangeError("signature must be 256 bytes")
        ww.writeBytes(previous.signature)
      }
    })
    writer.writeBool(this.data.unsignedContent !== null)
    if (this.data.unsignedContent !== null) writeChat(writer, this.data.unsignedContent)
    writer.writeVarInt(this.data.filterType ?? 0)
    if (this.data.filterType === 2) writer.writeByteArray(this.data.filterMask ?? new Uint8Array())
    writeChatTypeHolder(writer, this.data.chatType)
    writeChat(writer, this.data.networkName)
    writer.writeBool(this.data.targetName != null)
    if (this.data.targetName != null) writeChat(writer, this.data.targetName)
  }
}
