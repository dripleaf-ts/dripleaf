import {
  Reader,
  Writer,
  readArray,
  readTeamParameters,
  writeArray,
  writeTeamParameters,
  type TeamUpdate,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = TeamUpdate

export class PlayClientboundSetPlayerTeamPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 111
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_player_team"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetPlayerTeamPacket {
    const name = reader.readString()
    const method = reader.readU8()
    if (method === 1) return new PlayClientboundSetPlayerTeamPacket({ name, method, parameters: null, players: [] })
    if (method === 2)
      return new PlayClientboundSetPlayerTeamPacket({
        name,
        method,
        parameters: readTeamParameters(reader),
        players: [],
      })
    if (method === 0) {
      const parameters = readTeamParameters(reader)
      const players = readArray(reader, (rr) => rr.readString())
      return new PlayClientboundSetPlayerTeamPacket({ name, method, parameters, players })
    }
    const players = method === 3 || method === 4 ? readArray(reader, (rr) => rr.readString()) : []
    return new PlayClientboundSetPlayerTeamPacket({ name, method, parameters: null, players })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.name).writeU8(this.data.method)
    if (this.data.method === 0 && this.data.parameters) {
      writeTeamParameters(writer, this.data.parameters)
      writeArray(writer, this.data.players, (ww, player) => ww.writeString(player))
    } else if (this.data.method === 2 && this.data.parameters) writeTeamParameters(writer, this.data.parameters)
    else if (this.data.method === 3 || this.data.method === 4)
      writeArray(writer, this.data.players, (ww, player) => ww.writeString(player))
  }
}
