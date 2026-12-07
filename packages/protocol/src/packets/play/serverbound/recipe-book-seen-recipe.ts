import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { recipe: number }

export class PlayServerboundRecipeBookSeenRecipePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 48
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "recipe_book_seen_recipe"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundRecipeBookSeenRecipePacket {
    return new PlayServerboundRecipeBookSeenRecipePacket({ recipe: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.recipe)
  }
}
