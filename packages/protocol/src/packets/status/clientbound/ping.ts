import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { time: bigint }

export class StatusClientboundPingPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 1
  static readonly state = "status" as const
  static readonly direction = "toClient" as const
  static readonly name = "ping"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): StatusClientboundPingPacket {
    return new StatusClientboundPingPacket({ time: reader.readI64() })
  }

  write(writer: Writer): void {
    writer.writeI64(this.data.time)
  }
}
