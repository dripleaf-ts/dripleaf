import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { actionId: number }

export class PlayServerboundClientCommandPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 12
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "client_command"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundClientCommandPacket {
    return new PlayServerboundClientCommandPacket({ actionId: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.actionId)
  }
}
