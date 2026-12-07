import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { position: Vec3; slot: number }

export class PlayClientboundOpenSignEditorPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 61
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "open_sign_editor"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundOpenSignEditorPacket {
    return new PlayClientboundOpenSignEditorPacket({ position: reader.readPosition(), slot: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writePosition(this.data.position).writeVarInt(this.data.slot)
  }
}
