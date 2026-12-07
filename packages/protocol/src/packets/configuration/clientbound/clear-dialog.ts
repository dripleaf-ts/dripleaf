import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class ConfigurationClientboundClearDialogPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 18
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "clear_dialog"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): ConfigurationClientboundClearDialogPacket {
    return new ConfigurationClientboundClearDialogPacket(undefined)
  }

  write(_writer: Writer): void {}
}
