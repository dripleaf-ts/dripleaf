import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: bigint }

export class PlayClientboundPongResponsePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 63
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "pong_response"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPongResponsePacket {
    return new PlayClientboundPongResponsePacket({ id: reader.readU64() })
  }

  write(writer: Writer): void {
    writer.writeU64(this.data.id)
  }
}
