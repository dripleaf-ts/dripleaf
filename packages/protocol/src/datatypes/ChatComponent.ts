import type { ChatComponent } from "@dripleaf/chat"
import { toNbt, fromNbt } from "@dripleaf/chat"
import type { Codec } from "../buffer"
import type { PacketReader } from "../buffer/PacketReader"

export const ChatComponentCodec: Codec<ChatComponent> = {
  encode(writer, value) {
    writer.writeNbt(toNbt(value))
  },
  decode(reader: PacketReader) {
    try {
      return fromNbt(reader.readNbt())
    } catch {
      const start = reader.offset
      const end = reader.bytes.length
      const data = reader.bytes.slice(start, end)
      reader.offset = end
      try {
        return JSON.parse(new TextDecoder().decode(data)) as ChatComponent
      } catch {
        return new TextDecoder().decode(data)
      }
    }
  },
}
