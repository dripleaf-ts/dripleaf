import { Reader, Writer } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { entityId: number | null }

export class PlayServerboundSpectatorActionPacket extends Packet<PacketData, "toServer"> {
  static readonly id = 63
  static readonly state = "play" as const
  static readonly direction = "toServer" as const
  static readonly name = "spectator_action"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayServerboundSpectatorActionPacket {
    const id = reader.readVarInt()
    return new PlayServerboundSpectatorActionPacket({ entityId: id === 0 ? null : id - 1 })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.entityId === null ? 0 : this.data.entityId + 1)
  }
}
