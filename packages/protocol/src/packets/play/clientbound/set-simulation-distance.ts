import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { distance: number }

export class PlayClientboundSetSimulationDistancePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 113
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_simulation_distance"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetSimulationDistancePacket {
    return new PlayClientboundSetSimulationDistancePacket({ distance: reader.readVarInt() })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.distance)
  }
}
