import {
  Reader,
  Writer,
  readArray,
  readCommandNode,
  writeArray,
  writeCommandNode,
  type PacketCommandNode,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { nodes: PacketCommandNode[]; rootIndex: number }

export class PlayClientboundCommandsPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 16
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "commands"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundCommandsPacket {
    return new PlayClientboundCommandsPacket({
      nodes: readArray(reader, readCommandNode),
      rootIndex: reader.readVarInt(),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.nodes, writeCommandNode)
    writer.writeVarInt(this.data.rootIndex)
  }
}
