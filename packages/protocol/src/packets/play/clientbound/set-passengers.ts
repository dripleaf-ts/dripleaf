import { Reader, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { vehicle: number; passengers: number[] }

export class PlayClientboundSetPassengersPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 109
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_passengers"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetPassengersPacket {
    return new PlayClientboundSetPassengersPacket({
      vehicle: reader.readVarInt(),
      passengers: readArray(reader, (rr) => rr.readVarInt()),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.vehicle)
    writeArray(writer, this.data.passengers, (ww, passenger) => ww.writeVarInt(passenger))
  }
}
