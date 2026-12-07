import { Reader, Vec3, Writer, readAnonymousNbt, writeAnonymousNbt, type NbtValue } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { position: Vec3; type: number; nbt: NbtValue }

export class PlayClientboundBlockEntityDataPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 6
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "block_entity_data"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundBlockEntityDataPacket {
    return new PlayClientboundBlockEntityDataPacket({
      position: reader.readPosition(),
      type: reader.readVarInt(),
      nbt: readAnonymousNbt(reader),
    })
  }

  write(writer: Writer): void {
    writer.writePosition(this.data.position).writeVarInt(this.data.type)
    writeAnonymousNbt(writer, this.data.nbt)
  }
}
