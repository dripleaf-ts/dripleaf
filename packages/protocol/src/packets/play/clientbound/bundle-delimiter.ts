import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class PlayClientboundBundleDelimiterPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 0
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "bundle_delimiter"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): PlayClientboundBundleDelimiterPacket {
    return new PlayClientboundBundleDelimiterPacket(undefined)
  }

  write(_writer: Writer): void {}
}
