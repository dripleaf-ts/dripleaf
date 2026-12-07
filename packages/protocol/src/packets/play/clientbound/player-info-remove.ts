import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { players: string[] }

export class PlayClientboundPlayerInfoRemovePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 70
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "player_info_remove"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundPlayerInfoRemovePacket {
    return new PlayClientboundPlayerInfoRemovePacket({ players: readArray(reader, (rr) => rr.readUUID()) })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.players, (ww, uuid) => ww.writeUUID(uuid))
  }
}
