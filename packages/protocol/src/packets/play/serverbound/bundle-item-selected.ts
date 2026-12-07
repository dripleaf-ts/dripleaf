import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { slotId: number; selectedIndex: number }

export class PlayServerboundBundleItemSelectedPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 3
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "bundle_item_selected"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundBundleItemSelectedPacket {
    return new PlayServerboundBundleItemSelectedPacket({
      slotId: reader.readVarInt(),
      selectedIndex: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.slotId).writeVarInt(this.data.selectedIndex)
  }
}
