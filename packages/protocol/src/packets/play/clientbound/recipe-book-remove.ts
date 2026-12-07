import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { recipes: number[] }

export class PlayClientboundRecipeBookRemovePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 76
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "recipe_book_remove"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundRecipeBookRemovePacket {
    return new PlayClientboundRecipeBookRemovePacket({ recipes: readArray(reader, (rr) => rr.readVarInt()) })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.recipes, (ww, recipe) => ww.writeVarInt(recipe))
  }
}
