import {
  Reader,
  Writer,
  readArray,
  readHolderSet,
  readRecipeDisplay,
  writeArray,
  writeHolderSet,
  writeRecipeDisplay,
  type HolderSet,
  type RecipeDisplay,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

// vanilla ByteBufCodecs.OPTIONAL_VAR_INT: 0 = empty, otherwise value + 1
// (function declarations, not consts: immune to module-init ordering if a
// packet class is ever read while the protocol graph is still initializing)
function optionalVarInt(reader: Reader): number | null {
  const raw = reader.readVarInt()
  return raw === 0 ? null : raw - 1
}
function writeOptionalVarInt(writer: Writer, value: number | null): void {
  writer.writeVarInt(value === null ? 0 : value + 1)
}

type PacketData = {
  entries: {
    id: number
    display: RecipeDisplay
    // vanilla OptionalInt on the wire: 0 = no group, n = group n - 1
    group: number | null
    category: number
    requirements: HolderSet[] | null
    flags: number
  }[]
  replace: boolean
}

export class PlayClientboundRecipeBookAddPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 75
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "recipe_book_add"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundRecipeBookAddPacket {
    return new PlayClientboundRecipeBookAddPacket({
      entries: readArray(reader, (rr) => ({
        id: rr.readVarInt(),
        display: readRecipeDisplay(rr),
        group: optionalVarInt(rr),
        category: rr.readVarInt(),
        requirements: rr.readBool() ? readArray(rr, readHolderSet) : null,
        flags: rr.readU8(),
      })),
      replace: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.entries, (ww, entry) => {
      ww.writeVarInt(entry.id)
      writeRecipeDisplay(ww, entry.display)
      writeOptionalVarInt(ww, entry.group)
      ww.writeVarInt(entry.category)
      ww.writeBool(entry.requirements !== null)
      if (entry.requirements) writeArray(ww, entry.requirements, writeHolderSet)
      ww.writeU8(entry.flags)
    })
    writer.writeBool(this.data.replace)
  }
}
