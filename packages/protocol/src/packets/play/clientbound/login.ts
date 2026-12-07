import {
  PlayLogin,
  Reader,
  Writer,
  readArray,
  readSpawnInfo,
  writeArray,
  writeSpawnInfo,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = PlayLogin

export class PlayClientboundLoginPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 50
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "login"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundLoginPacket {
    return new PlayClientboundLoginPacket(
      new PlayLogin(
        reader.readI32(),
        reader.readBool(),
        readArray(reader, (rr) => rr.readString()),
        reader.readVarInt(),
        reader.readVarInt(),
        reader.readVarInt(),
        reader.readBool(),
        reader.readBool(),
        reader.readBool(),
        readSpawnInfo(reader),
        reader.readBool(),
        reader.readBool(),
      ),
    )
  }

  write(writer: Writer): void {
    writer.writeI32(this.data.entityId).writeBool(this.data.isHardcore)
    writeArray(writer, this.data.worldNames, (ww, name) => ww.writeString(name))
    writer
      .writeVarInt(this.data.maxPlayers)
      .writeVarInt(this.data.viewDistance)
      .writeVarInt(this.data.simulationDistance)
    writer
      .writeBool(this.data.reducedDebugInfo)
      .writeBool(this.data.enableRespawnScreen)
      .writeBool(this.data.doLimitedCrafting)
    writeSpawnInfo(writer, this.data.worldState)
    writer.writeBool(this.data.onlineMode).writeBool(this.data.enforcesSecureChat)
  }
}
