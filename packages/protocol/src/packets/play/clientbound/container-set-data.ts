import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { containerId: number; id: number; value: number }

export class PlayClientboundContainerSetDataPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 19
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "container_set_data"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundContainerSetDataPacket {
    return new PlayClientboundContainerSetDataPacket({
      containerId: reader.readVarInt(),
      id: reader.readI16(),
      value: reader.readI16(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.containerId).writeI16(this.data.id).writeI16(this.data.value)
  }
}
