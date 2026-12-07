import { Reader, Writer, readArray, writeArray, type AttributeSnapshot } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; values: AttributeSnapshot[] }

export class PlayClientboundUpdateAttributesPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 134
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "update_attributes"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundUpdateAttributesPacket {
    return new PlayClientboundUpdateAttributesPacket({
      entityId: reader.readVarInt(),
      values: readArray(reader, (rr) => ({
        attribute: rr.readVarInt(),
        base: rr.readF64(),
        modifiers: readArray(rr, (r2) => ({ id: r2.readString(), amount: r2.readF64(), operation: r2.readVarInt() })),
      })),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId)
    writeArray(writer, this.data.values, (ww, value) => {
      ww.writeVarInt(value.attribute).writeF64(value.base)
      writeArray(ww, value.modifiers, (r2, modifier) =>
        r2.writeString(modifier.id).writeF64(modifier.amount).writeVarInt(modifier.operation),
      )
    })
  }
}
