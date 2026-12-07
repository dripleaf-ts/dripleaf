import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { slot: number }

export class PlayServerboundSetCarriedItemPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 54
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "set_carried_item"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSetCarriedItemPacket {
    return new PlayServerboundSetCarriedItemPacket({ slot: reader.readI16() })
  }

  write(writer: Writer): void {
    writer.writeI16(this.data.slot)
  }
}
