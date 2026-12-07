import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: number }

export class PlayClientboundPingPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 62
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "ping"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPingPacket {
    return new PlayClientboundPingPacket({ id: reader.readU32() })
  }

  write(writer: Writer): void {
    writer.writeU32(this.data.id)
  }
}
