import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { x: number; z: number }

export class PlayClientboundForgetLevelChunkPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 38
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "forget_level_chunk"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundForgetLevelChunkPacket {
    return new PlayClientboundForgetLevelChunkPacket({ z: reader.readI32(), x: reader.readI32() })
  }

  write(writer: Writer): void {
    writer.writeI32(this.data.z).writeI32(this.data.x)
  }
}
