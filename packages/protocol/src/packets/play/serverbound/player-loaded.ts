import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = undefined

export class PlayServerboundPlayerLoadedPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 44
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "player_loaded"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(_reader: Reader): PlayServerboundPlayerLoadedPacket {
    return new PlayServerboundPlayerLoadedPacket(undefined)
  }

  write(_writer: Writer): void {}
}
