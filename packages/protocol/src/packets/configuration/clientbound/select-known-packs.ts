import { KnownPack, Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { packs: KnownPack[] }

export class ConfigurationClientboundSelectKnownPacksPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 15
  static readonly state = "configuration" as const
  static readonly direction = "toClient" as const
  static readonly name = "select_known_packs"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationClientboundSelectKnownPacksPacket {
    return new ConfigurationClientboundSelectKnownPacksPacket({
      packs: readArray(reader, (rr) => new KnownPack(rr.readString(), rr.readString(), rr.readString())),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.packs, (ww, p) => ww.writeString(p.namespace).writeString(p.id).writeString(p.version))
  }
}
