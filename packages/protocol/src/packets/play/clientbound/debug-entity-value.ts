import { Reader, Writer, readDebugValue, writeDebugValue } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; subscription: number; value: unknown }

export class PlayClientboundDebugEntityValuePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 28
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "debug/entity_value"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundDebugEntityValuePacket {
    const entityId = reader.readVarInt()
    const subscription = reader.readVarInt()
    const value = reader.readBool() ? readDebugValue(reader, subscription) : null
    return new PlayClientboundDebugEntityValuePacket({ entityId, subscription, value })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeVarInt(this.data.subscription)
    writer.writeBool(this.data.value !== null)
    if (this.data.value !== null) writeDebugValue(writer, this.data.subscription, this.data.value)
  }
}
