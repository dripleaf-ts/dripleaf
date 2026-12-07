import { Reader, Vec3, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { eventType: number; position: Vec3; data: number; global: boolean }

export class PlayClientboundLevelEventPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 47
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "level_event"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundLevelEventPacket {
    return new PlayClientboundLevelEventPacket({
      eventType: reader.readI32(),
      position: reader.readPosition(),
      data: reader.readI32(),
      global: reader.readBool(),
    })
  }

  write(writer: Writer): void {
    writer
      .writeI32(this.data.eventType)
      .writePosition(this.data.position)
      .writeI32(this.data.data)
      .writeBool(this.data.global)
  }
}
