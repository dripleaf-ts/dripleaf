import { Reader, TimeUpdate, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = TimeUpdate

export class PlayClientboundSetTimePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 115
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_time"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetTimePacket {
    return new PlayClientboundSetTimePacket(
      new TimeUpdate(
        reader.readU64(),
        readArray(reader, (rr) => ({
          clockId: rr.readVarInt(),
          time: rr.readVarLong(),
          partialTick: rr.readF32(),
          rate: rr.readF32(),
        })),
      ),
    )
  }

  write(writer: Writer): void {
    writer.writeU64(this.data.gameTime)
    writeArray(writer, this.data.clocks, (ww, clock) => {
      ww.writeVarInt(clock.clockId).writeVarLong(clock.time).writeF32(clock.partialTick).writeF32(clock.rate)
    })
  }
}
