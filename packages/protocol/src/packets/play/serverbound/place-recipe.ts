import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { containerId: number; recipe: number; shiftDown: boolean }

export class PlayServerboundPlaceRecipePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 39
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "place_recipe"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundPlaceRecipePacket {
    return new PlayServerboundPlaceRecipePacket({
      containerId: reader.readVarInt(),
      // 26.3: RecipeDisplayId (VarInt), not a resource-location string
      recipe: reader.readVarInt(),
      shiftDown: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.containerId).writeVarInt(this.data.recipe).writeBool(this.data.shiftDown)
  }
}
