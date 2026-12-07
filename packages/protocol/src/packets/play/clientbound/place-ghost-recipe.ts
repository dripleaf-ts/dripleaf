import { Reader, Writer, readRecipeDisplay, writeRecipeDisplay, type RecipeDisplay } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { containerId: number; recipe: RecipeDisplay }

export class PlayClientboundPlaceGhostRecipePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 64
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "place_ghost_recipe"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPlaceGhostRecipePacket {
    return new PlayClientboundPlaceGhostRecipePacket({
      containerId: reader.readVarInt(),
      recipe: readRecipeDisplay(reader),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.containerId)
    writeRecipeDisplay(writer, this.data.recipe)
  }
}
