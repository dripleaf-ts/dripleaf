import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { command: string }

export class PlayServerboundChatCommandPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 7
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "chat_command"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundChatCommandPacket {
    return new PlayServerboundChatCommandPacket({ command: reader.readString(256) })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.command)
  }
}
