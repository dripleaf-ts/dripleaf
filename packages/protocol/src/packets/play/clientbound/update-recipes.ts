import {
  Reader,
  Writer,
  readArray,
  readHolderSet,
  readSlotDisplay,
  writeArray,
  writeHolderSet,
  writeSlotDisplay,
  type HolderSet,
  type SlotDisplay,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  itemSets: { id: string; items: number[] }[]
  stonecutter: { input: HolderSet; display: SlotDisplay }[]
}

export class PlayClientboundUpdateRecipesPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 136
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "update_recipes"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundUpdateRecipesPacket {
    return new PlayClientboundUpdateRecipesPacket({
      itemSets: readArray(reader, (rr) => ({ id: rr.readString(), items: readArray(rr, (r2) => r2.readVarInt()) })),
      stonecutter: readArray(reader, (rr) => ({ input: readHolderSet(rr), display: readSlotDisplay(rr) })),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.itemSets, (ww, set) => {
      ww.writeString(set.id)
      writeArray(ww, set.items, (r2, item) => r2.writeVarInt(item))
    })
    writeArray(writer, this.data.stonecutter, (ww, entry) => {
      writeHolderSet(ww, entry.input)
      writeSlotDisplay(ww, entry.display)
    })
  }
}
