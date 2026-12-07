import {
  Reader,
  Writer,
  readArray,
  readChat,
  writeArray,
  writeChat,
  type ChatComponent,
} from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = {
  mapId: number
  scale: number
  locked: boolean
  decorations: { kind: number; x: number; y: number; rotation: number; name: ChatComponent | null }[] | null
  patch: { width: number; height: number; startX: number; startY: number; colors: Uint8Array } | null
}

export class PlayClientboundMapItemDataPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 52
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "map_item_data"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundMapItemDataPacket {
    const mapId = reader.readVarInt()
    const scale = reader.readU8()
    const locked = reader.readBool()
    const decorations = reader.readBool()
      ? readArray(reader, (rr) => ({
          kind: rr.readVarInt(),
          x: rr.readI8(),
          y: rr.readI8(),
          rotation: rr.readI8(),
          name: rr.readBool() ? readChat(rr) : null,
        }))
      : null
    const width = reader.readU8()
    const patch =
      width === 0
        ? null
        : {
            width,
            height: reader.readU8(),
            startX: reader.readU8(),
            startY: reader.readU8(),
            colors: reader.readByteArray(),
          }
    return new PlayClientboundMapItemDataPacket({ mapId, scale, locked, decorations, patch })
  }

  write(writer: Writer): void {
    writer.writeVarInt(this.data.mapId).writeU8(this.data.scale).writeBool(this.data.locked)
    writer.writeBool(this.data.decorations !== null)
    if (this.data.decorations) {
      writeArray(writer, this.data.decorations, (ww, decoration) => {
        ww.writeVarInt(decoration.kind).writeI8(decoration.x).writeI8(decoration.y).writeI8(decoration.rotation)
        ww.writeBool(decoration.name !== null)
        if (decoration.name !== null) writeChat(ww, decoration.name)
      })
    }
    if (this.data.patch) {
      writer
        .writeU8(this.data.patch.width)
        .writeU8(this.data.patch.height)
        .writeU8(this.data.patch.startX)
        .writeU8(this.data.patch.startY)
      writer.writeByteArray(this.data.patch.colors)
    } else writer.writeU8(0)
  }
}
