import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { uuid: string }

export class PlayServerboundTeleportToEntityPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 64
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "teleport_to_entity"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundTeleportToEntityPacket {
    return new PlayServerboundTeleportToEntityPacket({ uuid: reader.readUUID() })
  }

  write(writer: Writer): void {
    writer.writeUUID(this.data.uuid)
  }
}
