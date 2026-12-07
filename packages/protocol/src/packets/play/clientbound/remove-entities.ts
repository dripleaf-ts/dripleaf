import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityIds: number[] }

export class PlayClientboundRemoveEntitiesPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 78
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "remove_entities"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundRemoveEntitiesPacket {
    return new PlayClientboundRemoveEntitiesPacket({ entityIds: readArray(reader, (rr) => rr.readVarInt()) })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.entityIds, (ww, id) => ww.writeVarInt(id))
  }
}
