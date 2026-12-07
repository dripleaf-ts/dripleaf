import { Reader, Vec3, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  entityId: number
  steps: { position: Vec3; movement: Vec3; yaw: number; pitch: number; weight: number }[]
}

export class PlayClientboundMoveMinecartAlongTrackPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 56
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "move_minecart_along_track"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundMoveMinecartAlongTrackPacket {
    return new PlayClientboundMoveMinecartAlongTrackPacket({
      entityId: reader.readVarInt(),
      steps: readArray(reader, (rr) => ({
        position: { x: rr.readF64(), y: rr.readF64(), z: rr.readF64() },
        movement: { x: rr.readF64(), y: rr.readF64(), z: rr.readF64() },
        yaw: rr.readU8(),
        pitch: rr.readU8(),
        weight: rr.readF32(),
      })),
    })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId)
    writeArray(writer, this.data.steps, (ww, step) => {
      ww.writeF64(step.position.x).writeF64(step.position.y).writeF64(step.position.z)
      ww.writeF64(step.movement.x).writeF64(step.movement.y).writeF64(step.movement.z)
      ww.writeU8(step.yaw).writeU8(step.pitch).writeF32(step.weight)
    })
  }
}
