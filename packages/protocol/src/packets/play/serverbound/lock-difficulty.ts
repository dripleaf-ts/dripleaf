import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { locked: boolean }

export class PlayServerboundLockDifficultyPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 29
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "lock_difficulty"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundLockDifficultyPacket {
    return new PlayServerboundLockDifficultyPacket({ locked: reader.readBool() })
  }

  write(writer: Writer): void {
    writer.writeBool(this.data.locked)
  }
}
