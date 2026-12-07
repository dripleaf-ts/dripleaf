import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: bigint }

export class PlayServerboundPingRequestPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 38
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "ping_request"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundPingRequestPacket {
    return new PlayServerboundPingRequestPacket({ id: reader.readU64() })
  }

  write(writer: Writer): void {
    writer.writeU64(this.data.id)
  }
}
