import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { action: number; entries: string[] }

export class PlayClientboundCustomChatCompletionsPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 23
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "custom_chat_completions"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundCustomChatCompletionsPacket {
    return new PlayClientboundCustomChatCompletionsPacket({
      action: reader.readVarInt(),
      entries: readArray(reader, (rr) => rr.readString()),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.action)
    writeArray(writer, this.data.entries, (ww, entry) => ww.writeString(entry))
  }
}
