import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class PlayClientboundLowDiskSpaceWarningPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 51
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "low_disk_space_warning"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): PlayClientboundLowDiskSpaceWarningPacket {
    return new PlayClientboundLowDiskSpaceWarningPacket(undefined)
  }

  write(_writer: Writer): void {}
}
