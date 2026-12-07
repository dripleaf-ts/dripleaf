import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { containerId: number; buttonId: number }

export class PlayServerboundContainerButtonClickPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 17
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "container_button_click"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundContainerButtonClickPacket {
    return new PlayServerboundContainerButtonClickPacket({
      containerId: reader.readVarInt(),
      buttonId: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.containerId).writeVarInt(this.data.buttonId)
  }
}
