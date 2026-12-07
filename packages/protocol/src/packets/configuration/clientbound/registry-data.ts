import {
  Reader,
  Writer,
  readAnonymousNbt,
  readArray,
  writeAnonymousNbt,
  writeArray,
  type NbtValue,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { id: string; entries: { key: string; value: NbtValue | null }[] }

export class ConfigurationClientboundRegistryDataPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 7
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "registry_data"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundRegistryDataPacket {
    return new ConfigurationClientboundRegistryDataPacket({
      id: reader.readString(),
      entries: readArray(reader, (rr) => ({
        key: rr.readString(),
        value: rr.readBool() ? readAnonymousNbt(rr) : null,
      })),
    })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.id)
    writeArray(writer, this.data.entries, (ww, e) => {
      ww.writeString(e.key).writeBool(!!e.value)
      if (e.value) writeAnonymousNbt(ww, e.value)
    })
  }
}
