import {
  Reader,
  Writer,
  readChat,
  readChatDecoration,
  writeChat,
  writeChatDecoration,
  type ChatComponent,
  type ChatDecoration,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  message: ChatComponent
  chatType: number
  chat: ChatDecoration | null
  narration: ChatDecoration | null
  senderName: ChatComponent
  targetName: ChatComponent | null
}

export class PlayClientboundDisguisedChatPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 33
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "disguised_chat"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundDisguisedChatPacket {
    const message = readChat(reader)
    const chatType = reader.readVarInt()
    const chat = chatType === 0 ? readChatDecoration(reader) : null
    const narration = chatType === 0 ? readChatDecoration(reader) : null
    // ChatType.Bound continues with the sender name and optional target name
    const senderName = readChat(reader)
    const targetName = reader.readBool() ? readChat(reader) : null
    return new PlayClientboundDisguisedChatPacket({ message, chatType, chat, narration, senderName, targetName })
  }

  write(writer: Writer): void {
    writeChat(writer, this.data.message)
    writer.writeVarInt(this.data.chatType)
    if (this.data.chatType === 0) {
      if (this.data.chat) writeChatDecoration(writer, this.data.chat)
      if (this.data.narration) writeChatDecoration(writer, this.data.narration)
    }
    writeChat(writer, this.data.senderName)
    writer.writeBool(this.data.targetName !== null)
    if (this.data.targetName) writeChat(writer, this.data.targetName)
  }
}
