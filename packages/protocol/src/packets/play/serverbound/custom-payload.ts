import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { identifier: string; data: Uint8Array }

export class PlayServerboundCustomPayloadPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 22
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "custom_payload"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundCustomPayloadPacket {
    return new PlayServerboundCustomPayloadPacket({ identifier: reader.readString(), data: reader.readRest() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.identifier).writeBytes(this.data.data)
  }
}
