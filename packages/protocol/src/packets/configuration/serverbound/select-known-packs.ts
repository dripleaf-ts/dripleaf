import { KnownPack, Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { packs: KnownPack[] }

export class ConfigurationServerboundSelectKnownPacksPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 7
  static readonly state = "configuration" as const
  static readonly direction = "toServer" as const
  static readonly name = "select_known_packs"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): ConfigurationServerboundSelectKnownPacksPacket {
    return new ConfigurationServerboundSelectKnownPacksPacket({
      packs: readArray(reader, (rr) => new KnownPack(rr.readString(), rr.readString(), rr.readString())),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.packs, (ww, p) => ww.writeString(p.namespace).writeString(p.id).writeString(p.version))
  }
}
