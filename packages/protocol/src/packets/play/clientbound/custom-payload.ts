import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { identifier: string; data: Uint8Array }

export class PlayClientboundCustomPayloadPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 24
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "custom_payload"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundCustomPayloadPacket {
    return new PlayClientboundCustomPayloadPacket({ identifier: reader.readString(), data: reader.readRest() })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.identifier).writeBytes(this.data.data)
  }
}
