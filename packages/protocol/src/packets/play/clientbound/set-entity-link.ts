import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { sourceId: number; destId: number }

export class PlayClientboundSetEntityLinkPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 102
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_entity_link"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetEntityLinkPacket {
    return new PlayClientboundSetEntityLinkPacket({ sourceId: reader.readI32(), destId: reader.readI32() })
  }

  write(writer: Writer): void {
    writer.writeI32(this.data.sourceId).writeI32(this.data.destId)
  }
}
