import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entries: { key: string; value: string }[] }

export class PlayServerboundSetGameRulePacket extends Packet<PacketData, "toServer"> {
  static readonly id = 58
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "set_game_rule"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSetGameRulePacket {
    return new PlayServerboundSetGameRulePacket({
      entries: readArray(reader, (rr) => ({ key: rr.readString(), value: rr.readString() })),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.entries, (ww, entry) => ww.writeString(entry.key).writeString(entry.value))
  }
}
