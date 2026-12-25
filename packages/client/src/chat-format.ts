import {
  nbtToPlain,
  type ChatComponent,
  type ChatTypeHolder,
  type NbtValue,
  type RegistryData,
} from "@dripleaf/protocol"

interface Decoration {
  translationKey: string
  parameters: readonly (string | number)[]
  style: NbtValue | null
}

function styleFields(style: NbtValue | null): Record<string, unknown> {
  if (!style || style.type !== "compound") return {}
  const plain = nbtToPlain(style)
  if (!plain || typeof plain !== "object" || Array.isArray(plain)) return {}

  const raw = plain as Record<string, unknown>
  const out: Record<string, unknown> = {}
  if (typeof raw.color === "string") out.color = raw.color
  for (const key of ["bold", "italic", "underlined", "strikethrough", "obfuscated"] as const) {
    if (typeof raw[key] === "boolean") out[key] = raw[key]
    else if (typeof raw[key] === "number") out[key] = raw[key] !== 0
    else if (typeof raw[key] === "bigint") out[key] = raw[key] !== 0n
  }
  if (typeof raw.insertion === "string") out.insertion = raw.insertion
  if (typeof raw.font === "string") out.font = raw.font
  if (raw.clickEvent && typeof raw.clickEvent === "object") out.clickEvent = raw.clickEvent
  if (raw.hoverEvent && typeof raw.hoverEvent === "object") out.hoverEvent = raw.hoverEvent
  return out
}

function decorationOf(holder: ChatTypeHolder | null | undefined, registry: RegistryData): Decoration | undefined {
  if (!holder) return undefined
  if (holder.id === 0) return holder.inline?.chat
  return registry.chatType(holder.id)?.chat
}

export interface FormatPlayerChatOptions {
  chatType?: ChatTypeHolder | null
  registry: RegistryData
  sender: ChatComponent
  content: ChatComponent
  target?: ChatComponent
  networkName?: ChatComponent
  plainMessage?: string
}

export function formatPlayerChat(options: FormatPlayerChatOptions): ChatComponent {
  const decoration = decorationOf(options.chatType, options.registry)
  if (!decoration?.translationKey) {
    return options.networkName ?? options.plainMessage ?? options.sender
  }

  const args = decoration.parameters.map((parameter) => {
    switch (parameter) {
      case "sender":
      case 0:
        return options.sender
      case "target":
      case 1:
        return options.target ?? ""
      case "content":
      case 2:
        return options.content
      default:
        // vanilla ByIdMap ZERO strategy: unknown parameters resolve to sender
        return options.sender
    }
  })

  return {
    translate: decoration.translationKey,
    with: args,
    ...styleFields(decoration.style),
  }
}
