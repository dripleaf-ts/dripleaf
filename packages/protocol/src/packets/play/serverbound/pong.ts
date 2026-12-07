import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: number }

export class PlayServerboundPongPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 45
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "pong"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundPongPacket {
    return new PlayServerboundPongPacket({ id: reader.readU32() })
  }

  write(writer: Writer): void {
    writer.writeU32(this.data.id)
  }
}
