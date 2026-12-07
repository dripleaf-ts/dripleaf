import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number; onGround: boolean; yaw: number; pitch: number }

export class PlayClientboundMoveEntityRotPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 57
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "move_entity_rot"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundMoveEntityRotPacket {
    const entityId = reader.readVarInt()
    const onGround = reader.readBool()
    return new PlayClientboundMoveEntityRotPacket({
      entityId,
      onGround,
      yaw: (reader.readI8() * 360) / 256,
      pitch: (reader.readI8() * 360) / 256,
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeBool(this.data.onGround)
    writer.writeI8(Math.round((this.data.yaw * 256) / 360)).writeI8(Math.round((this.data.pitch * 256) / 360))
  }
}
