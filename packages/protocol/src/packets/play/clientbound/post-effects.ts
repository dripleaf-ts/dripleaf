import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { effects: string[] }

export class PlayClientboundPostEffectsPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 83
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "post_effects"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPostEffectsPacket {
    return new PlayClientboundPostEffectsPacket({ effects: readArray(reader, (rr) => rr.readString()) })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.effects, (ww, effect) => ww.writeString(effect))
  }
}
