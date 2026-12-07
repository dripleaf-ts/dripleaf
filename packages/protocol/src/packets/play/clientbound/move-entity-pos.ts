import { EntityMove, Reader, Writer, readMoveEntity, writeMoveEntity } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = EntityMove

export class PlayClientboundMoveEntityPosPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 54
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "move_entity_pos"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundMoveEntityPosPacket {
    return new PlayClientboundMoveEntityPosPacket(readMoveEntity(reader, false))
  }

  write(writer: Writer): void {
    writeMoveEntity(writer, this.data, false)
  }
}
