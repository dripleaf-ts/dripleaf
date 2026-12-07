import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: number; command: string }

export class PlayServerboundCommandSuggestionPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 15
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "command_suggestion"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundCommandSuggestionPacket {
    return new PlayServerboundCommandSuggestionPacket({ id: reader.readVarInt(), command: reader.readString() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.id).writeString(this.data.command)
  }
}
