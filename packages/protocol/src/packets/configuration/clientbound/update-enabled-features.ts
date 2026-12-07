import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { features: string[] }

export class ConfigurationClientboundUpdateEnabledFeaturesPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 13
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "update_enabled_features"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundUpdateEnabledFeaturesPacket {
    return new ConfigurationClientboundUpdateEnabledFeaturesPacket({
      features: readArray(reader, (rr) => rr.readString()),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.features, (ww, feature) => ww.writeString(feature))
  }
}
