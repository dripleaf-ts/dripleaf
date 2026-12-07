import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { name: string }

export class PlayServerboundRenameItemPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 49
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "rename_item"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundRenameItemPacket {
    return new PlayServerboundRenameItemPacket({ name: reader.readString() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.name)
  }
}
