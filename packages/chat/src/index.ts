import { lookupTranslation, parseTranslation } from "./language"

export { formatTranslation, hasTranslation, lookupTranslation, translate } from "./language"

export type ChatScore = {
  name?: string
  objective?: string
  value?: string | number
  fallback?: string
}

export type ChatComponent =
  | string
  | {
      text?: string
      translate?: string
      fallback?: string
      with?: ChatComponent[]
      extra?: ChatComponent[]
      keybind?: string
      score?: ChatScore
      selector?: string
      separator?: ChatComponent
      nbt?: string
      interpret?: boolean
      plain?: boolean
      color?: string
      bold?: boolean
      italic?: boolean
      underlined?: boolean
      strikethrough?: boolean
      obfuscated?: boolean
      [key: string]: unknown
    }
  | ChatComponent[]

export class ChatStyle {
  color?: string
  bold?: boolean
  italic?: boolean
  underlined?: boolean
  strikethrough?: boolean
  obfuscated?: boolean

  constructor(init: Partial<ChatStyle> = {}) {
    Object.assign(this, init)
  }
}

export class ChatSegment {
  constructor(
    public text: string,
    public style: ChatStyle,
  ) {}
}

const colors: Record<string, string> = {
  black: "0;0;0",
  dark_blue: "0;0;170",
  dark_green: "0;170;0",
  dark_aqua: "0;170;170",
  dark_red: "170;0;0",
  dark_purple: "170;0;170",
  gold: "255;170;0",
  gray: "170;170;170",
  dark_gray: "85;85;85",
  blue: "85;85;255",
  green: "85;255;85",
  aqua: "85;255;255",
  red: "255;85;85",
  light_purple: "255;85;255",
  yellow: "255;255;85",
  white: "255;255;255",
}

function styleOf(component: Record<string, unknown>, inherited: ChatStyle): ChatStyle {
  const style = new ChatStyle(inherited)
  if (typeof component.color === "string") style.color = component.color
  for (const field of ["bold", "italic", "underlined", "strikethrough", "obfuscated"] as const) {
    const value = component[field]
    if (typeof value === "boolean") style[field] = value
    else if (value === 0 || value === 1 || value === 0n || value === 1n) style[field] = value === 1 || value === 1n
  }
  return style
}

function ansiColor(color: string | undefined): string | undefined {
  if (!color) return
  const named = colors[color]
  if (named) return `38;2;${named}`
  const hex = /^#([0-9a-f]{6})$/i.exec(color)
  if (!hex) return
  const n = Number.parseInt(hex[1], 16)
  return `38;2;${(n >> 16) & 0xff};${(n >> 8) & 0xff};${n & 0xff}`
}

function ansiCode(style: ChatStyle): string {
  const codes: string[] = []
  const color = ansiColor(style.color)
  if (color) codes.push(color)
  if (style.bold) codes.push("1")
  if (style.italic) codes.push("3")
  if (style.underlined) codes.push("4")
  if (style.obfuscated) codes.push("5")
  if (style.strikethrough) codes.push("9")
  return codes.length ? `\x1b[${codes.join(";")}m` : ""
}

function renderTokens(tokens: readonly (string | number)[], args: ChatSegment[][], style: ChatStyle): ChatSegment[] {
  const out: ChatSegment[] = []
  for (const token of tokens) {
    if (typeof token === "number") out.push(...(args[token] ?? []))
    else out.push(new ChatSegment(token, style))
  }
  return out
}

function unknownTranslation(key: string, args: ChatSegment[][], style: ChatStyle): ChatSegment[] {
  const out: ChatSegment[] = [new ChatSegment(key, style)]
  for (const arg of args) out.push(new ChatSegment(" ", style), ...arg)
  return out
}

function resolveText(component: Record<string, unknown>, args: ChatSegment[][], style: ChatStyle): ChatSegment[] {
  if (typeof component.translate === "string") {
    const template =
      lookupTranslation(component.translate) ??
      (typeof component.fallback === "string" ? component.fallback : undefined)
    return template === undefined
      ? unknownTranslation(component.translate, args, style)
      : renderTokens(parseTranslation(template), args, style)
  }

  if (typeof component.keybind === "string") {
    const template = lookupTranslation(component.keybind) ?? lookupTranslation(`key.${component.keybind}`)
    return [new ChatSegment(template === undefined ? component.keybind : template, style)]
  }

  if (component.score && typeof component.score === "object") {
    const score = component.score as ChatScore
    const text = score.value ?? score.fallback ?? (typeof component.fallback === "string" ? component.fallback : "")
    return [new ChatSegment(String(text), style)]
  }

  if (typeof component.selector === "string") {
    return [new ChatSegment(typeof component.fallback === "string" ? component.fallback : "", style)]
  }

  if (typeof component.nbt === "string") {
    return [new ChatSegment(typeof component.fallback === "string" ? component.fallback : "", style)]
  }

  return [new ChatSegment(typeof component.text === "string" ? component.text : "", style)]
}

export function chatToSegments(component: ChatComponent | undefined | null, inherited: ChatStyle = {}): ChatSegment[] {
  if (component == null) return []
  if (typeof component === "string") return [new ChatSegment(component, inherited)]
  if (Array.isArray(component)) return component.flatMap((part) => chatToSegments(part, inherited))

  const style = styleOf(component, inherited)
  // vanilla sends numeric/boolean translate args (e.g. "filled %s blocks")
  const args = (Array.isArray(component.with) ? component.with : []).map((arg) => {
    const raw: unknown = arg
    return typeof raw === "number" || typeof raw === "bigint" || typeof raw === "boolean"
      ? [new ChatSegment(String(raw), style)]
      : chatToSegments(arg, style)
  })
  const out = resolveText(component, args, style)
  if (Array.isArray(component.extra)) {
    for (const part of component.extra) out.push(...chatToSegments(part, style))
  }
  return out
}

export function chatToPlain(component: ChatComponent | undefined | null): string {
  return chatToSegments(component)
    .map((segment) => segment.text)
    .join("")
}

export function chatToAnsi(component: ChatComponent | undefined | null): string {
  return chatToSegments(component)
    .map((segment) => {
      const code = ansiCode(segment.style)
      return code ? `${code}${segment.text}\x1b[0m` : segment.text
    })
    .join("")
}

export function chatToStrings(component: ChatComponent | undefined | null): string[] {
  return chatToSegments(component).map((segment) => segment.text)
}

export function toChatComponent(value: unknown): ChatComponent {
  if (typeof value === "string") return value
  if (Array.isArray(value)) return value as ChatComponent[]
  if (value && typeof value === "object") return value as ChatComponent
  return String(value ?? "")
}
