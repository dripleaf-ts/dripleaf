import { Reader, Writer, readArray, writeArray, type GameRuleEntry } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { values: GameRuleEntry[] }

export class PlayClientboundGameRuleValuesPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 40
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "game_rule_values"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundGameRuleValuesPacket {
    return new PlayClientboundGameRuleValuesPacket({
      values: readArray(reader, (rr) => ({ key: rr.readVarInt(), value: rr.readString() })),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.values, (ww, rule) => ww.writeVarInt(rule.key).writeString(rule.value))
  }
}
