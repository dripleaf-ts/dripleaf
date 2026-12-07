import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { source: number | null; name: string | null }

export class PlayClientboundStopSoundPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 121
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "stop_sound"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundStopSoundPacket {
    const flags = reader.readU8()
    return new PlayClientboundStopSoundPacket({
      source: (flags & 1) !== 0 ? reader.readVarInt() : null,
      name: (flags & 2) !== 0 ? reader.readString() : null,
    })
  }

  write(writer: Writer): void {
    writer.writeU8((this.data.source !== null ? 1 : 0) | (this.data.name !== null ? 2 : 0))
    if (this.data.source !== null) writer.writeVarInt(this.data.source)
    if (this.data.name !== null) writer.writeString(this.data.name)
  }
}
