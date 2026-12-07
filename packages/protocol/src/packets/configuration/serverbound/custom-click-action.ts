import { Reader, Writer, readOptionalNbt, writeAnonymousNbt, type NbtValue } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: string; payload: NbtValue | null }

export class ConfigurationServerboundCustomClickActionPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 8
  static readonly state = "configuration" as const
  static readonly direction = "toServer" as const
  static readonly name = "custom_click_action"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationServerboundCustomClickActionPacket {
    return new ConfigurationServerboundCustomClickActionPacket({
      id: reader.readString(),
      payload: readOptionalNbt(new Reader(reader.readByteArray())),
    })
  }

  write(writer: Writer): void {
    const payload = new Writer()
    if (this.data.payload === null) payload.writeU8(0)
    else writeAnonymousNbt(payload, this.data.payload)
    writer.writeString(this.data.id).writeByteArray(payload.finish())
  }
}
