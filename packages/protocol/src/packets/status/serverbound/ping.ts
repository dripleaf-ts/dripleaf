import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { time: bigint }

export class StatusServerboundPingPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 1
  static readonly state = "status" as const
  static readonly direction = "toServer" as const
  static readonly name = "ping"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): StatusServerboundPingPacket {
    return new StatusServerboundPingPacket({ time: reader.readI64() })
  }

  write(writer: Writer): void {
    writer.writeI64(this.data.time)
  }
}
