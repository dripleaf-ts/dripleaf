import { ProtocolError, Reader } from "@dripleaf/codec"
import type { PacketCommandNode } from "./packet-payloads"

export type StringArgumentType = "singleWord" | "quotablePhrase" | "greedyPhrase"

export type ArgumentProperties =
  | { type: "number"; min?: number | bigint; max?: number | bigint }
  | { type: "string"; stringType: StringArgumentType }
  | { type: "entity"; single: boolean; playersOnly: boolean }
  | { type: "scoreHolder"; allowsMultiple: boolean }
  | { type: "registry"; registry: string }
  | { type: "time"; min: number }

export interface ArgumentParser {
  id: number

  name: string

  properties: ArgumentProperties | null
}

interface BaseCommandNode {
  index: number
  executable: boolean
  children: number[]
  redirect: number | null
  restricted: boolean
}

export interface RootCommandNode extends BaseCommandNode {
  kind: "root"
}

export interface LiteralCommandNode extends BaseCommandNode {
  kind: "literal"
  name: string
}

export interface ArgumentCommandNode extends BaseCommandNode {
  kind: "argument"
  name: string
  parser: ArgumentParser
  suggestionsType: string | null
}

export type CommandNode = RootCommandNode | LiteralCommandNode | ArgumentCommandNode

export interface CommandTree {
  nodes: CommandNode[]
  rootIndex: number
}

export function commandTreeFromPacket(packet: { nodes: PacketCommandNode[]; rootIndex: number }): CommandTree {
  const nodes = packet.nodes.map((node, index): CommandNode => {
    const base = {
      index,
      executable: node.executable,
      children: node.children,
      redirect: node.redirect,
      restricted: node.restricted,
    }
    if (node.type === 0) return { ...base, kind: "root" }
    if (node.type === 1) return { ...base, kind: "literal", name: node.name }

    const id = node.parser?.type ?? 0
    const parser: ArgumentParser = {
      id,
      name: argumentParserName(id) ?? `unknown:${id}`,
      properties: null,
    }
    const raw = node.parser
    if (raw) {
      if (id >= 1 && id <= 4) {
        parser.properties = {
          type: "number",
          ...(raw.min !== null ? { min: raw.min } : {}),
          ...(raw.max !== null ? { max: raw.max } : {}),
        }
      } else if (id === 5) {
        parser.properties = {
          type: "string",
          stringType: (["singleWord", "quotablePhrase", "greedyPhrase"] as const)[raw.stringType] ?? "singleWord",
        }
      } else if (id === 6) {
        parser.properties = { type: "entity", single: raw.single, playersOnly: raw.playersOnly }
      } else if (id === 31) {
        parser.properties = { type: "scoreHolder", allowsMultiple: raw.allowsMultiple }
      } else if (id === 43) {
        parser.properties = { type: "time", min: Number(raw.min ?? 0) }
      } else if (id >= 44 && id <= 48) {
        parser.properties = { type: "registry", registry: raw.identifier }
      }
    }
    return {
      ...base,
      kind: "argument",
      name: node.name,
      parser,
      suggestionsType: node.suggestions,
    }
  })
  return { nodes, rootIndex: packet.rootIndex }
}

const ARGUMENT_PARSERS = [
  "brigadier:bool",
  "brigadier:float",
  "brigadier:double",
  "brigadier:integer",
  "brigadier:long",
  "brigadier:string",
  "minecraft:entity",
  "minecraft:game_profile",
  "minecraft:block_pos",
  "minecraft:column_pos",
  "minecraft:vec3",
  "minecraft:vec2",
  "minecraft:block_state",
  "minecraft:block_predicate",
  "minecraft:item_stack",
  "minecraft:item_predicate",
  "minecraft:team_color",
  "minecraft:hex_color",
  "minecraft:component",
  "minecraft:style",
  "minecraft:message",
  "minecraft:nbt_compound_tag",
  "minecraft:nbt_tag",
  "minecraft:nbt_path",
  "minecraft:objective",
  "minecraft:objective_criteria",
  "minecraft:operation",
  "minecraft:particle",
  "minecraft:angle",
  "minecraft:rotation",
  "minecraft:scoreboard_slot",
  "minecraft:score_holder",
  "minecraft:swizzle",
  "minecraft:team",
  "minecraft:item_slot",
  "minecraft:item_slots",
  "minecraft:resource_location",
  "minecraft:function",
  "minecraft:entity_anchor",
  "minecraft:int_range",
  "minecraft:float_range",
  "minecraft:dimension",
  "minecraft:gamemode",
  "minecraft:time",
  "minecraft:resource_or_tag",
  "minecraft:resource_or_tag_key",
  "minecraft:resource",
  "minecraft:resource_key",
  "minecraft:resource_selector",
  "minecraft:template_mirror",
  "minecraft:template_rotation",
  "minecraft:heightmap",
  "minecraft:loot_table",
  "minecraft:loot_predicate",
  "minecraft:loot_modifier",
  "minecraft:context_float_provider",
  "minecraft:context_int_provider",
  "minecraft:slot_source",
  "minecraft:dialog",
  "minecraft:feature",
  "minecraft:swing_animation",
  "minecraft:uuid",
] as const

export function argumentParserName(id: number): string | undefined {
  return ARGUMENT_PARSERS[id]
}

function readNumber(reader: Reader, parserId: number): number | bigint {
  switch (parserId) {
    case 1:
      return reader.readF32()
    case 2:
      return reader.readF64()
    case 3:
      return reader.readI32()
    default:
      return reader.readI64()
  }
}

function readArgumentProperties(reader: Reader, parserId: number): ArgumentProperties | null {
  switch (parserId) {
    case 1:
    case 2:
    case 3:
    case 4: {
      const flags = reader.readU8()
      const min = flags & 0x01 ? readNumber(reader, parserId) : undefined
      const max = flags & 0x02 ? readNumber(reader, parserId) : undefined
      return {
        type: "number",
        ...(min !== undefined ? { min } : {}),
        ...(max !== undefined ? { max } : {}),
      }
    }
    case 5: {
      const stringType = reader.readVarInt()
      if (stringType > 2) throw new ProtocolError(`unknown string argument type ${stringType}`)
      return {
        type: "string",
        stringType: (["singleWord", "quotablePhrase", "greedyPhrase"] as const)[stringType],
      }
    }
    case 6: {
      const flags = reader.readU8()
      return { type: "entity", single: (flags & 0x01) !== 0, playersOnly: (flags & 0x02) !== 0 }
    }
    case 31: {
      const flags = reader.readU8()
      return { type: "scoreHolder", allowsMultiple: (flags & 0x01) !== 0 }
    }
    case 43:
      return { type: "time", min: reader.readI32() }
    case 44:
    case 45:
    case 46:
    case 47:
    case 48:
      return { type: "registry", registry: reader.readString() }
    default:
      return null
  }
}

function readNode(reader: Reader, index: number): CommandNode {
  const flags = reader.readU8()
  const kind = flags & 0x03
  const executable = (flags & 0x04) !== 0
  const hasRedirect = (flags & 0x08) !== 0
  const hasSuggestions = (flags & 0x10) !== 0
  const restricted = (flags & 0x20) !== 0

  const childCount = reader.readVarInt()
  if (childCount < 0 || childCount > reader.remaining) throw new ProtocolError(`bad command child count ${childCount}`)
  const children = Array.from({ length: childCount }, () => reader.readVarInt())
  const redirect = hasRedirect ? reader.readVarInt() : null

  if (kind === 0) return { kind: "root", index, executable, children, redirect, restricted }

  const name = reader.readString()
  if (kind === 1) return { kind: "literal", index, executable, children, redirect, restricted, name }

  if (kind === 2) {
    const parserId = reader.readVarInt()
    const parserName = argumentParserName(parserId)
    if (!parserName) throw new ProtocolError(`unknown argument parser id ${parserId}`)
    const properties = readArgumentProperties(reader, parserId)
    const suggestionsType = hasSuggestions ? reader.readString() : null
    return {
      kind: "argument",
      index,
      executable,
      children,
      redirect,
      restricted,
      name,
      parser: { id: parserId, name: parserName, properties },
      suggestionsType,
    }
  }

  throw new ProtocolError(`unknown command node type ${kind}`)
}

export function readCommandTree(reader: Reader): CommandTree {
  const count = reader.readVarInt()
  if (count < 0 || count > reader.remaining) throw new ProtocolError(`bad command node count ${count}`)
  const nodes = Array.from({ length: count }, (_, index) => readNode(reader, index))
  const rootIndex = reader.readVarInt()

  const root = nodes[rootIndex]
  if (!root || root.kind !== "root") throw new ProtocolError(`bad command root index ${rootIndex}`)

  for (const node of nodes) {
    for (const child of node.children) {
      if (!nodes[child]) throw new ProtocolError(`command node ${node.index} has bad child ${child}`)
    }
    if (node.redirect !== null && !nodes[node.redirect]) {
      throw new ProtocolError(`command node ${node.index} has bad redirect ${node.redirect}`)
    }
  }

  return { nodes, rootIndex }
}

export interface ParseResult {
  node: CommandNode
  remaining: string
}

export interface PositionValue {
  x: number
  y: number
  z: number
  relative: [boolean, boolean, boolean]
  local: boolean
}

export interface RotationValue {
  yaw: number
  pitch: number
  relative: [boolean, boolean]
}

export interface NumberRange {
  min?: number
  max?: number
}

export type ArgumentValue = boolean | number | bigint | string | string[] | PositionValue | RotationValue | NumberRange

export interface ParsedArgument {
  value: ArgumentValue

  remaining: string
}

export interface FullParseResult {
  node: CommandNode
  args: Record<string, ArgumentValue>
  matchedArguments: MatchedArgument[]
  remaining: string
}

export interface MatchedArgument {
  node: ArgumentCommandNode
  value: ArgumentValue
  start: number
  end: number
}

function normalizeInput(input: string): { text: string; offset: number } {
  let offset = input.length - input.trimStart().length
  let text = input.slice(offset)
  if (text.startsWith("/")) {
    // offsets must keep pointing into the original input: slide past the
    // slash only, and let match() account for any following whitespace
    offset += 1
    text = text.slice(1)
  }
  return { text, offset }
}

function readToken(text: string): { token: string; rest: string } {
  const end = text.search(/\s/)
  return end === -1 ? { token: text, rest: "" } : { token: text.slice(0, end), rest: text.slice(end) }
}

// like readToken, but whitespace inside (), [] or {} groups and inside
// double quotes does not split (selectors like @a[name="John Doe"], nbt, ...)
function readBalancedToken(text: string): { token: string; rest: string } {
  let depth = 0
  let quoted = false
  let escaped = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!
    if (quoted) {
      if (escaped) escaped = false
      else if (char === "\\") escaped = true
      else if (char === '"') quoted = false
      continue
    }
    if (char === '"') quoted = true
    else if (char === "(" || char === "[" || char === "{") depth++
    else if (char === ")" || char === "]" || char === "}") depth = Math.max(0, depth - 1)
    else if (depth === 0 && /\s/.test(char)) return { token: text.slice(0, i), rest: text.slice(i) }
  }
  return { token: text, rest: "" }
}

function nextToken(text: string): { token: string; rest: string } | null {
  const trimmed = text.trimStart()
  return trimmed === "" ? null : readToken(trimmed)
}

const INT_RE = /^[-+]?\d+$/
const FLOAT_RE = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/
const RESOURCE_LOCATION_RE = /^#?(?:[a-z0-9_.-]+:)?[a-z0-9_./-]+$/i

function parseNumericToken(token: string, integer: boolean): number | null {
  if (integer) {
    if (!INT_RE.test(token)) return null
    const value = Number(token)
    return Number.isSafeInteger(value) ? value : null
  }
  if (!FLOAT_RE.test(token)) return null
  const value = Number(token)
  return Number.isFinite(value) ? value : null
}

function compareNumbers(a: number | bigint, b: number | bigint): number {
  if (typeof a === "bigint" || typeof b === "bigint") {
    const left = BigInt(a)
    const right = BigInt(b)
    return left < right ? -1 : left > right ? 1 : 0
  }
  return a < b ? -1 : a > b ? 1 : 0
}

function inBounds(value: number | bigint, properties: ArgumentProperties | null): boolean {
  if (properties?.type !== "number") return true
  if (properties.min !== undefined && compareNumbers(value, properties.min) < 0) return false
  if (properties.max !== undefined && compareNumbers(value, properties.max) > 0) return false
  return true
}

function parseNumberArgument(
  parserId: number,
  properties: ArgumentProperties | null,
  text: string,
): ParsedArgument | null {
  const { token, rest } = readToken(text)
  let value: number | bigint

  if (parserId === 4) {
    if (!INT_RE.test(token)) return null
    value = BigInt(token)
  } else {
    const parsed = parseNumericToken(token, parserId === 3)
    if (parsed === null) return null
    value = parsed
  }

  return inBounds(value, properties) ? { value, remaining: rest } : null
}

function parseStringArgument(stringType: StringArgumentType, text: string): ParsedArgument | null {
  if (stringType === "greedyPhrase") return { value: text, remaining: "" }

  if (stringType === "quotablePhrase" && text.startsWith('"')) {
    let value = ""
    let escaped = false
    for (let i = 1; i < text.length; i++) {
      const char = text[i]
      if (escaped) {
        value += char
        escaped = false
      } else if (char === "\\") {
        escaped = true
      } else if (char === '"') {
        return { value, remaining: text.slice(i + 1) }
      } else {
        value += char
      }
    }
    return null
  }

  const { token, rest } = readToken(text)
  return { value: token, remaining: rest }
}

interface CoordinatePart {
  value: number
  kind: "absolute" | "relative" | "local"
}

function parseCoordinate(token: string, integer: boolean, allowLocal: boolean): CoordinatePart | null {
  if (token.startsWith("~")) {
    if (token === "~") return { value: 0, kind: "relative" }
    const value = parseNumericToken(token.slice(1), integer)
    return value === null ? null : { value, kind: "relative" }
  }
  if (allowLocal && token.startsWith("^")) {
    if (token === "^") return { value: 0, kind: "local" }
    const value = parseNumericToken(token.slice(1), integer)
    return value === null ? null : { value, kind: "local" }
  }
  const value = parseNumericToken(token, integer)
  return value === null ? null : { value, kind: "absolute" }
}

function parsePosition(text: string, dimensions: 2 | 3, integer: boolean, allowLocal: boolean): ParsedArgument | null {
  const parts: CoordinatePart[] = []
  let remaining = text

  for (let i = 0; i < dimensions; i++) {
    const next = nextToken(remaining)
    if (!next) return null
    const part = parseCoordinate(next.token, integer, allowLocal)
    if (!part) return null
    parts.push(part)
    remaining = next.rest
  }

  const x = parts[0].value
  const y = dimensions === 3 ? parts[1].value : 0
  const z = dimensions === 3 ? parts[2].value : parts[1].value
  const relative: [boolean, boolean, boolean] = [
    parts[0].kind === "relative",
    dimensions === 3 ? parts[1].kind === "relative" : false,
    dimensions === 3 ? parts[2].kind === "relative" : parts[1].kind === "relative",
  ]

  return {
    value: { x, y, z, relative, local: parts.some((part) => part.kind === "local") },
    remaining,
  }
}

function parseRotation(text: string): ParsedArgument | null {
  const yaw = nextToken(text)
  if (!yaw) return null
  const pitch = nextToken(yaw.rest)
  if (!pitch) return null
  const parse = (token: string): { value: number; relative: boolean } | null => {
    if (token === "~") return { value: 0, relative: true }
    if (token.startsWith("~")) {
      const value = parseNumericToken(token.slice(1), false)
      return value === null ? null : { value, relative: true }
    }
    const value = parseNumericToken(token, false)
    return value === null ? null : { value, relative: false }
  }
  const first = parse(yaw.token)
  const second = parse(pitch.token)
  if (!first || !second) return null
  return {
    value: { yaw: first.value, pitch: second.value, relative: [first.relative, second.relative] },
    remaining: pitch.rest,
  }
}

function parseRangeArgument(text: string, integer: boolean): ParsedArgument | null {
  const { token, rest } = readToken(text)
  const parts = token.split("..")
  if (parts.length > 2) return null

  if (parts.length === 1) {
    const value = parseNumericToken(token, integer)
    return value === null ? null : { value: { min: value, max: value }, remaining: rest }
  }

  const [minText, maxText] = parts
  if (minText === "" && maxText === "") return { value: {}, remaining: rest }

  const min = minText === "" ? undefined : parseNumericToken(minText, integer)
  const max = maxText === "" ? undefined : parseNumericToken(maxText, integer)
  if (min === null || max === null) return null
  if (min !== undefined && max !== undefined && min > max) return null

  return {
    value: {
      ...(min !== undefined ? { min } : {}),
      ...(max !== undefined ? { max } : {}),
    },
    remaining: rest,
  }
}

function parseTimeArgument(text: string, min: number): ParsedArgument | null {
  const { token, rest } = readToken(text)
  const match = /^(-?\d+)([std]?)$/.exec(token)
  if (!match) return null
  const amount = Number(match[1])
  const unit = match[2]
  const ticks = unit === "s" ? amount * 20 : unit === "d" ? amount * 24000 : amount
  if (ticks < min) return null
  return { value: ticks, remaining: rest }
}

const GAMEMODES = ["survival", "creative", "adventure", "spectator"] as const

function parseTokenArgument(text: string, validate?: (token: string) => boolean): ParsedArgument | null {
  const { token, rest } = readBalancedToken(text)
  if (token === "") return null
  if (validate && !validate(token)) return null
  return { value: token, remaining: rest }
}

// entity selectors, player names, UUIDs and #tags — a bare number or a
// quoted phrase belongs to a sibling argument (e.g. /tp vec3), not here
const ENTITY_TOKEN_RE = /^(@[a-zA-Z](\[.*\])?|#[\w.:-]+|[0-9a-fA-F]{8}-[0-9a-fA-F-]{27,}|[\w.-]+)$/s
const NUMERIC_TOKEN_RE = /^[-+]?(?:\d+\.?\d*|\.\d+)$/

function parseEntityArgument(text: string): ParsedArgument | null {
  return parseTokenArgument(text, (token) => ENTITY_TOKEN_RE.test(token) && !NUMERIC_TOKEN_RE.test(token))
}

function parseResourceLocation(text: string): ParsedArgument | null {
  return parseTokenArgument(text, (token) => RESOURCE_LOCATION_RE.test(token))
}

function parseScoreHolder(properties: ArgumentProperties | null, text: string): ParsedArgument | null {
  const { token, rest } = readToken(text)
  if (token === "") return null
  if (properties?.type === "scoreHolder" && properties.allowsMultiple) {
    return { value: token.split(",").filter(Boolean), remaining: rest }
  }
  return { value: token, remaining: rest }
}

export function parseArgumentValue(node: ArgumentCommandNode, input: string): ParsedArgument | null {
  const text = input.trimStart()
  if (text === "") return null

  const { id, properties } = node.parser

  switch (id) {
    case 0: {
      const { token, rest } = readToken(text)
      if (token === "true") return { value: true, remaining: rest }
      if (token === "false") return { value: false, remaining: rest }
      return null
    }
    case 1:
    case 2:
    case 3:
    case 4:
      return parseNumberArgument(id, properties, text)
    case 5:
      return properties?.type === "string" ? parseStringArgument(properties.stringType, text) : null
    case 6:
    case 7:
      return parseEntityArgument(text)
    case 8:
      return parsePosition(text, 3, true, false)
    case 9:
      return parsePosition(text, 2, true, false)
    case 10:
      return parsePosition(text, 3, false, true)
    case 11:
      return parsePosition(text, 2, false, true)
    case 18: {
      // component: a JSON object/array, a quoted string, or a bare word —
      // unlike minecraft:message it does not swallow the rest of the input
      if (text.startsWith("{") || text.startsWith("[")) {
        const { token, rest } = readBalancedToken(text)
        return token === "" ? null : { value: token, remaining: rest }
      }
      return text.startsWith('"') ? parseStringArgument("quotablePhrase", text) : parseTokenArgument(text)
    }
    case 20:
      return { value: text, remaining: "" }
    case 24:
    case 33:
      return parseTokenArgument(text)
    case 28: {
      const { token, rest } = readToken(text)
      const value = parseNumericToken(token, false)
      return value === null ? null : { value, remaining: rest }
    }
    case 29:
      return parseRotation(text)
    case 31:
      return parseScoreHolder(properties, text)
    case 34:
    case 35:
      return parseTokenArgument(text)
    case 36:
    case 37:
    case 41:
    case 44:
    case 45:
    case 46:
    case 47:
    case 48:
      return parseResourceLocation(text)
    case 39:
      return parseRangeArgument(text, true)
    case 40:
      return parseRangeArgument(text, false)
    case 42:
      return parseTokenArgument(text, (token) => (GAMEMODES as readonly string[]).includes(token))
    case 43:
      return parseTimeArgument(text, properties?.type === "time" ? properties.min : 0)
    default:
      return parseTokenArgument(text)
  }
}

const STATIC_ARGUMENT_SUGGESTIONS: Partial<Record<number, readonly string[]>> = {
  0: ["true", "false"],
  38: ["eyes", "feet"],
  42: GAMEMODES,
}

export function argumentSuggestions(node: ArgumentCommandNode, partial: string): string[] {
  const values = STATIC_ARGUMENT_SUGGESTIONS[node.parser.id] ?? []
  return values.filter((value) => value.startsWith(partial))
}

export class CommandDispatcher {
  constructor(readonly tree: CommandTree) {}

  private get root(): CommandNode {
    const root = this.tree.nodes[this.tree.rootIndex]
    if (!root) throw new ProtocolError(`bad command root index ${this.tree.rootIndex}`)
    return root
  }

  private children(node: CommandNode, seenRedirects = new Set<number>()): CommandNode[] {
    if (node.redirect !== null) {
      if (seenRedirects.has(node.redirect)) return []
      seenRedirects.add(node.redirect)
      const target = this.tree.nodes[node.redirect]
      return target ? this.children(target, seenRedirects) : []
    }
    return node.children.map((index) => this.tree.nodes[index]).filter((n): n is CommandNode => !!n)
  }

  private literalChild(node: CommandNode, token: string): LiteralCommandNode | undefined {
    return this.children(node).find(
      (child): child is LiteralCommandNode => child.kind === "literal" && child.name === token,
    )
  }

  parse(input: string): ParseResult | null {
    let current = this.root
    let text = normalizeInput(input).text
    if (text.trim() === "") return null
    let matched = false

    while (text.length > 0) {
      const end = text.search(/\s/)
      const token = end === -1 ? text : text.slice(0, end)
      const child = this.literalChild(current, token)

      if (!child) {
        if (!matched) return null
        return { node: current, remaining: text }
      }

      current = child
      matched = true
      text = text.slice(token.length)
      if (text.trim() === "") return { node: current, remaining: "" }
      text = text.trimStart()
    }

    return { node: current, remaining: "" }
  }

  match(input: string): FullParseResult | null {
    let current = this.root
    const normalized = normalizeInput(input)
    let text = normalized.text
    let consumed = 0
    const args: Record<string, ArgumentValue> = {}
    const matchedArguments: MatchedArgument[] = []

    while (true) {
      const leading = text.trimStart()
      const whitespace = text.length - leading.length
      if (leading === "") {
        if (current === this.root && matchedArguments.length === 0) return null
        return { node: current, args, matchedArguments, remaining: "" }
      }

      const { token, rest } = readToken(leading)
      const literal = this.literalChild(current, token)
      if (literal) {
        current = literal
        consumed += whitespace + token.length
        text = rest
        continue
      }

      let advanced = false
      for (const child of this.children(current)) {
        if (child.kind !== "argument") continue
        const parsed = parseArgumentValue(child, leading)
        if (!parsed || parsed.remaining.trim() === leading.trim()) continue
        args[child.name] = parsed.value
        const start = normalized.offset + consumed + whitespace
        const end = start + leading.length - parsed.remaining.length
        matchedArguments.push({ node: child, value: parsed.value, start, end })
        current = child
        consumed += whitespace + leading.length - parsed.remaining.length
        text = parsed.remaining
        advanced = true
        break
      }

      if (!advanced) {
        return current === this.root ? null : { node: current, args, matchedArguments, remaining: leading }
      }
    }
  }

  suggest(input: string, nodes?: readonly CommandNode[]): string[] {
    return this.suggestFrom(this.root, normalizeInput(input).text, nodes)
  }

  private suggestFrom(node: CommandNode, text: string, nodes?: readonly CommandNode[]): string[] {
    const leading = text.trimStart()
    if (leading === "") return this.childSuggestions(node, "", nodes)

    const { token, rest } = readToken(leading)

    if (rest !== "") {
      const literal = this.literalChild(node, token)
      if (literal) return this.suggestFrom(literal, rest, nodes)

      for (const child of this.children(node)) {
        if (child.kind !== "argument") continue
        const parsed = parseArgumentValue(child, leading)
        if (!parsed || parsed.remaining.trim() === leading.trim()) continue
        return this.suggestFrom(child, parsed.remaining, nodes)
      }
      return []
    }

    const literal = this.literalChild(node, token)
    if (literal) return [literal.name]

    const suggestions: string[] = []
    for (const child of nodes ?? this.children(node)) {
      if (child.kind === "literal") {
        if (child.name.startsWith(token)) suggestions.push(child.name)
      } else if (child.kind === "argument") {
        if (token === "" || child.name.startsWith(token)) suggestions.push(`<${child.name}>`)
        suggestions.push(...argumentSuggestions(child, token))
      }
    }
    return [...new Set(suggestions)]
  }

  private childSuggestions(node: CommandNode, partial: string, nodes?: readonly CommandNode[]): string[] {
    const suggestions: string[] = []
    for (const child of nodes ?? this.children(node)) {
      if (child.kind === "literal") {
        if (child.name.startsWith(partial)) suggestions.push(child.name)
      } else if (child.kind === "argument") {
        if (partial === "" || child.name.startsWith(partial)) suggestions.push(`<${child.name}>`)
        suggestions.push(...argumentSuggestions(child, partial))
      }
    }
    return [...new Set(suggestions)]
  }
}
