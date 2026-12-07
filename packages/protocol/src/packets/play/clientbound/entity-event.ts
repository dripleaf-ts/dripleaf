import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; eventId: number }

export class PlayClientboundEntityEventPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 34
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "entity_event"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundEntityEventPacket {
    return new PlayClientboundEntityEventPacket({ entityId: reader.readI32(), eventId: reader.readI8() })
  }

  write(writer: Writer): void {
    writer.writeI32(this.data.entityId).writeI8(this.data.eventId)
  }
}
