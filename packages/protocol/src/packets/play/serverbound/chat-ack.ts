import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { messages: number }

export class PlayServerboundChatAckPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 6
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "chat_ack"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundChatAckPacket {
    return new PlayServerboundChatAckPacket({ messages: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.messages)
  }
}
