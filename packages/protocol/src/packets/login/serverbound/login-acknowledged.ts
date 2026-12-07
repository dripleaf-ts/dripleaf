import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class LoginServerboundLoginAcknowledgedPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 3
  static readonly state = "login" as const
  static readonly direction = "toServer" as const
  static readonly name = "login_acknowledged"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): LoginServerboundLoginAcknowledgedPacket {
    return new LoginServerboundLoginAcknowledgedPacket(undefined)
  }

  write(_writer: Writer): void {}
}
