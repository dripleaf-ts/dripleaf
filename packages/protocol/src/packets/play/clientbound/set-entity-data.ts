import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; raw: Uint8Array }

export class PlayClientboundSetEntityDataPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 101
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_entity_data"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetEntityDataPacket {
    return new PlayClientboundSetEntityDataPacket({ entityId: reader.readVarInt(), raw: reader.readRest() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeBytes(this.data.raw)
  }
}
