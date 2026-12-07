import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { slot: number }

export class PlayClientboundSetHeldSlotPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 107
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_held_slot"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetHeldSlotPacket {
    return new PlayClientboundSetHeldSlotPacket({ slot: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.slot)
  }
}
