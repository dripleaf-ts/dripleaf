import { Reader, SpawnInfo, Writer, readSpawnInfo, writeSpawnInfo } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { worldState: SpawnInfo; copyMetadata: number }

export class PlayClientboundRespawnPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 84
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "respawn"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundRespawnPacket {
    return new PlayClientboundRespawnPacket({ worldState: readSpawnInfo(reader), copyMetadata: reader.readU8() })
  }

  write(writer: Writer): void {
    writeSpawnInfo(writer, this.data.worldState)
    writer.writeU8(this.data.copyMetadata)
  }
}
