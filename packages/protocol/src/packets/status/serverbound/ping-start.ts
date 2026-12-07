import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class StatusServerboundPingStartPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 0
  static readonly state = "status" as const
  static readonly direction = "toServer" as const
  static readonly name = "ping_start"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): StatusServerboundPingStartPacket {
    return new StatusServerboundPingStartPacket(undefined)
  }

  write(_writer: Writer): void {}
}
