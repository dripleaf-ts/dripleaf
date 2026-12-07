import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; action: number }

export class PlayClientboundAnimatePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 2
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "animate"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundAnimatePacket {
    return new PlayClientboundAnimatePacket({ entityId: reader.readVarInt(), action: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeVarInt(this.data.action)
  }
}
