import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { containerId: number; inventoryColumns: number; entityId: number }

export class PlayClientboundMountScreenOpenPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 42
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "mount_screen_open"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundMountScreenOpenPacket {
    return new PlayClientboundMountScreenOpenPacket({
      containerId: reader.readVarInt(),
      inventoryColumns: reader.readVarInt(),
      entityId: reader.readI32(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.containerId).writeVarInt(this.data.inventoryColumns).writeI32(this.data.entityId)
  }
}
