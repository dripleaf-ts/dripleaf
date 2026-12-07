import { Reader, UpdateLight, Writer, readByteArrays, writeByteArrays } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = UpdateLight

export class PlayClientboundLightUpdatePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 49
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "light_update"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundLightUpdatePacket {
    return new PlayClientboundLightUpdatePacket(
      new UpdateLight(
        reader.readVarIntSigned(),
        reader.readVarIntSigned(),
        reader.readByteArray(),
        reader.readByteArray(),
        reader.readByteArray(),
        reader.readByteArray(),
        readByteArrays(reader),
        readByteArrays(reader),
      ),
    )
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.x).writeVarInt(this.data.z)
    writer.writeByteArray(this.data.skyLightMask)
    writer.writeByteArray(this.data.blockLightMask)
    writer.writeByteArray(this.data.emptySkyLightMask)
    writer.writeByteArray(this.data.emptyBlockLightMask)
    writeByteArrays(writer, this.data.skyLight)
    writeByteArrays(writer, this.data.blockLight)
  }
}
