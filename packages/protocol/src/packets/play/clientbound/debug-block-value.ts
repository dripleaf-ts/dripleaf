import { Reader, Vec3, Writer, readDebugValue, writeDebugValue } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { blockPos: Vec3; subscription: number; value: unknown }

export class PlayClientboundDebugBlockValuePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 26
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "debug/block_value"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundDebugBlockValuePacket {
    const blockPos = reader.readPosition()
    const subscription = reader.readVarInt()
    const value = reader.readBool() ? readDebugValue(reader, subscription) : null
    return new PlayClientboundDebugBlockValuePacket({ blockPos, subscription, value })
  }

  write(writer: Writer): void {
    writer.writePosition(this.data.blockPos).writeVarInt(this.data.subscription)
    writer.writeBool(this.data.value !== null)
    if (this.data.value !== null) writeDebugValue(writer, this.data.subscription, this.data.value)
  }
}
