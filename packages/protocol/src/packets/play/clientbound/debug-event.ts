import { Reader, Writer, readDebugValue, writeDebugValue } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { subscription: number; value: unknown }

export class PlayClientboundDebugEventPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 29
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "debug/event"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundDebugEventPacket {
    const subscription = reader.readVarInt()
    return new PlayClientboundDebugEventPacket({ subscription, value: readDebugValue(reader, subscription) })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.subscription)
    writeDebugValue(writer, this.data.subscription, this.data.value)
  }
}
