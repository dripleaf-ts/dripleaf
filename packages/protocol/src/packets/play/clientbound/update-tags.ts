import { Reader, Writer, readArray, writeArray, type TagEntry } from "../../../packet-payloads"
import { Packet } from "../../packet"

type PacketData = { tags: TagEntry[] }

export class PlayClientboundUpdateTagsPacket extends Packet<PacketData, "toClient"> {
  static readonly id = 137
  static readonly state = "play" as const
  static readonly direction = "toClient" as const
  static readonly name = "update_tags"

  constructor(readonly data: PacketData) {
    super()
  }

  static read(reader: Reader): PlayClientboundUpdateTagsPacket {
    return new PlayClientboundUpdateTagsPacket({
      tags: readArray(reader, (rr) => ({
        id: rr.readString(),
        tags: readArray(rr, (r2) => ({
          name: r2.readString(),
          elements: readArray(r2, (r3) => r3.readVarInt()),
        })),
      })),
    })
  }

  write(writer: Writer): void {
    writeArray(writer, this.data.tags, (ww, entry) => {
      ww.writeString(entry.id)
      writeArray(ww, entry.tags, (r2, tag) => {
        r2.writeString(tag.name)
        writeArray(r2, tag.elements, (r3, element) => r3.writeVarInt(element))
      })
    })
  }
}
