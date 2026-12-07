import { Reader, Vec3, Writer, readArray, writeArray } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  entityId: number
  pathKind: number
  position: Vec3 | null
  steps: { position: Vec3; tickOffset: number }[]
  yaw: number
  pitch: number
  onGround: boolean
}

export class PlayClientboundEntityPositionSyncPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 35
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "entity_position_sync"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundEntityPositionSyncPacket {
    const entityId = reader.readVarInt()
    const pathKind = reader.readVarInt()
    let position: Vec3 | null = null
    let steps: {
      position: Vec3
      tickOffset: number
    }[] = []
    if (pathKind === 0) position = { x: reader.readF64(), y: reader.readF64(), z: reader.readF64() }
    else
      steps = readArray(reader, (rr) => ({
        position: { x: rr.readF64(), y: rr.readF64(), z: rr.readF64() },
        tickOffset: rr.readVarInt(),
      }))
    const yaw = reader.readF32()
    const pitch = reader.readF32()
    const onGround = reader.readBool()
    return new PlayClientboundEntityPositionSyncPacket({ entityId, pathKind, position, steps, yaw, pitch, onGround })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId).writeVarInt(this.data.pathKind)
    if (this.data.pathKind === 0 && this.data.position)
      writer.writeF64(this.data.position.x).writeF64(this.data.position.y).writeF64(this.data.position.z)
    else
      writeArray(writer, this.data.steps, (ww, step) =>
        ww.writeF64(step.position.x).writeF64(step.position.y).writeF64(step.position.z).writeVarInt(step.tickOffset),
      )
    writer.writeF32(this.data.yaw).writeF32(this.data.pitch).writeBool(this.data.onGround)
  }
}
