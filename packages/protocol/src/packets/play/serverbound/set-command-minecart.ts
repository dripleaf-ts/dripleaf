import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; command: string; trackOutput: boolean }

export class PlayServerboundSetCommandMinecartPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 56
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "set_command_minecart"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSetCommandMinecartPacket {
    return new PlayServerboundSetCommandMinecartPacket({
      entityId: reader.readVarInt(),
      command: reader.readString(),
      trackOutput: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeString(this.data.command).writeBool(this.data.trackOutput)
  }
}
