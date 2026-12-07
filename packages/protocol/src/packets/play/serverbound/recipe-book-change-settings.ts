import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { bookType: number; open: boolean; filtering: boolean }

export class PlayServerboundRecipeBookChangeSettingsPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 47
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "recipe_book_change_settings"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundRecipeBookChangeSettingsPacket {
    return new PlayServerboundRecipeBookChangeSettingsPacket({
      bookType: reader.readVarInt(),
      open: reader.readBool(),
      filtering: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.bookType).writeBool(this.data.open).writeBool(this.data.filtering)
  }
}
