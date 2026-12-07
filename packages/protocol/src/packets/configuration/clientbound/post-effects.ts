import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { effects: string[] }

export class ConfigurationClientboundPostEffectsPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 10
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "post_effects"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundPostEffectsPacket {
    return new ConfigurationClientboundPostEffectsPacket({ effects: readArray(reader, (rr) => rr.readString()) })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.effects, (ww, effect) => ww.writeString(effect))
  }
}
