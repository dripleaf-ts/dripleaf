import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { cameraId: number }

export class PlayClientboundSetCameraPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 95
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_camera"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetCameraPacket {
    return new PlayClientboundSetCameraPacket({ cameraId: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.cameraId)
  }
}
