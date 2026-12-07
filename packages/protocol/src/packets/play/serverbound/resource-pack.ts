import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: string; action: number }

export class PlayServerboundResourcePackPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 50
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "resource_pack"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundResourcePackPacket {
    return new PlayServerboundResourcePackPacket({ id: reader.readUUID(), action: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeUUID(this.data.id).writeVarInt(this.data.action)
  }
}
