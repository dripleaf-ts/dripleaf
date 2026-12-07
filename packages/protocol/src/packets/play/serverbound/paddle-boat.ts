import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { left: boolean; right: boolean }

export class PlayServerboundPaddleBoatPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 35
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "paddle_boat"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundPaddleBoatPacket {
    return new PlayServerboundPaddleBoatPacket({ left: reader.readBool(), right: reader.readBool() })
  }

  write(writer: Writer): void {
    writer.writeBool(this.data.left).writeBool(this.data.right)
  }
}
