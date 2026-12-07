import {
  Reader,
  Writer,
  readChat,
  readNumberFormat,
  writeChat,
  writeNumberFormat,
  type ObjectiveUpdate,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = ObjectiveUpdate

export class PlayClientboundSetObjectivePacket extends Packet<PacketData, "toClient"> {
  static readonly id = 108
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "set_objective"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundSetObjectivePacket {
    const objectiveName = reader.readString()
    const method = reader.readU8()
    if (method === 1)
      return new PlayClientboundSetObjectivePacket({
        objectiveName,
        method,
        displayName: null,
        renderType: 0,
        numberFormat: null,
      })
    const displayName = readChat(reader)
    const renderType = reader.readVarInt()
    const numberFormat = reader.readBool() ? readNumberFormat(reader) : null
    return new PlayClientboundSetObjectivePacket({ objectiveName, method, displayName, renderType, numberFormat })
  }

  write(writer: Writer): void {
    writer.writeString(this.data.objectiveName).writeU8(this.data.method)
    if (this.data.method === 1) return
    writeChat(writer, this.data.displayName ?? "")
    writer.writeVarInt(this.data.renderType)
    writer.writeBool(this.data.numberFormat !== null)
    if (this.data.numberFormat) writeNumberFormat(writer, this.data.numberFormat)
  }
}
