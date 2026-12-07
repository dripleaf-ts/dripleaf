import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  craftingOpen: boolean
  craftingFiltering: boolean
  furnaceOpen: boolean
  furnaceFiltering: boolean
  blastFurnaceOpen: boolean
  blastFurnaceFiltering: boolean
  smokerOpen: boolean
  smokerFiltering: boolean
}

export class PlayClientboundRecipeBookSettingsPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 77
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "recipe_book_settings"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundRecipeBookSettingsPacket {
    return new PlayClientboundRecipeBookSettingsPacket({
      craftingOpen: reader.readBool(),
      craftingFiltering: reader.readBool(),
      furnaceOpen: reader.readBool(),
      furnaceFiltering: reader.readBool(),
      blastFurnaceOpen: reader.readBool(),
      blastFurnaceFiltering: reader.readBool(),
      smokerOpen: reader.readBool(),
      smokerFiltering: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writeBool(this.data.craftingOpen).writeBool(this.data.craftingFiltering)
    writer.writeBool(this.data.furnaceOpen).writeBool(this.data.furnaceFiltering)
    writer.writeBool(this.data.blastFurnaceOpen).writeBool(this.data.blastFurnaceFiltering)
    writer.writeBool(this.data.smokerOpen).writeBool(this.data.smokerFiltering)
  }
}
