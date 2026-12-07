import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { x: number; z: number }

export class PlayClientboundSetBorderCenterPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 90
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_border_center"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetBorderCenterPacket {
    return new PlayClientboundSetBorderCenterPacket({ x: reader.readF64(), z: reader.readF64() })
  }

  write(writer: Writer): void {
    writer.writeF64(this.data.x).writeF64(this.data.z)
  }
}
