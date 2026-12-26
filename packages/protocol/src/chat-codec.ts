import { toChatComponent, type ChatComponent } from "@dripleaf/chat"
import { type Reader, type Writer } from "@dripleaf/codec"
import { NbtTag, nbtToPlain, readAnonymousNbt, tagId, writeAnonymousNbt, type NbtValue } from "@dripleaf/nbt"

const booleanFields = new Set(["bold", "italic", "underlined", "strikethrough", "obfuscated", "interpret", "plain"])

function unwrapListEntry(entry: NbtValue): NbtValue {
  if (entry.type === "compound" && Object.keys(entry.value).length === 1 && Object.hasOwn(entry.value, ""))
    return entry.value[""]
  return entry
}

function readValue(tag: NbtValue): unknown {
  if (tag.type === "list") return tag.value.map((item) => readValue(unwrapListEntry(item)))
  if (tag.type === "compound") {
    return Object.fromEntries(
      Object.entries(tag.value).map(([key, value]) => [
        key,
        value.type === "byte" && booleanFields.has(key) ? value.value !== 0 : readValue(value),
      ]),
    )
  }
  return nbtToPlain(tag)
}

function writeValue(value: unknown): NbtValue {
  if (typeof value === "string") return { type: "string", value }
  if (typeof value === "boolean") return { type: "byte", value: Number(value) }
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= -0x80000000 && value <= 0x7fffffff
      ? { type: "int", value }
      : { type: "double", value }
  }
  if (typeof value === "bigint") return { type: "long", value }
  if (value instanceof Uint8Array) return { type: "byteArray", value }
  if (Array.isArray(value)) {
    const items = value.map(writeValue)
    const elementType = items.length ? tagId(items[0]) : NbtTag.end
    if (elementType !== NbtTag.compound && items.every((item) => tagId(item) === elementType))
      return { type: "list", elementType, value: items }
    return {
      type: "list",
      elementType: NbtTag.compound,
      value: items.map((item) =>
        item.type === "compound" && unwrapListEntry(item) === item ? item : { type: "compound", value: { "": item } },
      ),
    }
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, field]) => field !== undefined && field !== null)
    return {
      type: "compound",
      value: Object.fromEntries(
        entries.map(([key, field]) => {
          // Vanilla's show_entity hover codec stores a UUID as four NBT ints.
          if (
            key === "uuid" &&
            "action" in value &&
            value.action === "show_entity" &&
            Array.isArray(field) &&
            field.length === 4 &&
            field.every((part) => Number.isInteger(part) && part >= -0x80000000 && part <= 0x7fffffff)
          ) {
            return [key, { type: "intArray", value: field } satisfies NbtValue]
          }
          return [key, writeValue(field)]
        }),
      ),
    }
  }
  throw new TypeError("chat component contains an unsupported NBT value")
}

export function readChat(reader: Reader): ChatComponent {
  return toChatComponent(readValue(readAnonymousNbt(reader)))
}

export function writeChat(writer: Writer, value: ChatComponent): void {
  writeAnonymousNbt(writer, writeValue(value))
}
