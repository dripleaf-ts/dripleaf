import { EntityMove, Reader, Writer, readMoveEntity, writeMoveEntity } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = EntityMove

export class PlayClientboundMoveEntityPosRotPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 55
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "move_entity_pos_rot"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundMoveEntityPosRotPacket {
    return new PlayClientboundMoveEntityPosRotPacket(readMoveEntity(reader, true))
  }

  write(writer: Writer): void {
    writeMoveEntity(writer, this.data, true)
  }
}
