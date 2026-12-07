import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { inputs: number }

export class PlayServerboundPlayerInputPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 43
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "player_input"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundPlayerInputPacket {
    return new PlayServerboundPlayerInputPacket({ inputs: reader.readU8() })
  }

  write(writer: Writer): void {
    writer.writeU8(this.data.inputs)
  }
}
