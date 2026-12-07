import {
  Reader,
  Writer,
  readArray,
  readChat,
  writeArray,
  writeChat,
  type SuggestionEntry,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: number; start: number; length: number; suggestions: SuggestionEntry[] }

export class PlayClientboundCommandSuggestionsPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 15
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "command_suggestions"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundCommandSuggestionsPacket {
    return new PlayClientboundCommandSuggestionsPacket({
      id: reader.readVarInt(),
      start: reader.readVarInt(),
      length: reader.readVarInt(),
      suggestions: readArray(reader, (rr) => ({ text: rr.readString(), tooltip: rr.readBool() ? readChat(rr) : null })),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.id).writeVarInt(this.data.start).writeVarInt(this.data.length)
    writeArray(writer, this.data.suggestions, (ww, suggestion) => {
      ww.writeString(suggestion.text)
      ww.writeBool(suggestion.tooltip !== null)
      if (suggestion.tooltip !== null) writeChat(ww, suggestion.tooltip)
    })
  }
}
