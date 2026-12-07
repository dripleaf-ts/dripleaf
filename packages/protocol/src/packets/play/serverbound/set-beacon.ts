import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { primary: number | null; secondary: number | null }

export class PlayServerboundSetBeaconPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 53
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "set_beacon"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSetBeaconPacket {
    return new PlayServerboundSetBeaconPacket({
      primary: reader.readBool() ? reader.readVarInt() : null,
      secondary: reader.readBool() ? reader.readVarInt() : null,
    })
  }

  write(writer: Writer): void {
    writer.writeBool(this.data.primary !== null)
    if (this.data.primary !== null) writer.writeVarInt(this.data.primary)
    writer.writeBool(this.data.secondary !== null)
    if (this.data.secondary !== null) writer.writeVarInt(this.data.secondary)
  }
}
