import { describe, expect, test } from "bun:test"
import {
  CommandDispatcher,
  argumentParserName,
  commandTreeFromPacket,
  parseArgumentValue,
  readCommandTree,
  type ArgumentCommandNode,
  type ArgumentProperties,
  type CommandTree,
  type LiteralCommandNode,
  type RootCommandNode,
} from "../packages/protocol/src/brigadier"
import { Reader } from "@dripleaf/codec"
import { CommandRegistry } from "../packages/bot/src/commands"

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0))
const string = (text: string) => [text.length, ...ascii(text)]

const tinyTree = new Uint8Array([
  3,
  0x00,
  1,
  1,
  0x05,
  1,
  2,
  ...string("help"),
  0x12,
  0,
  ...string("target"),
  5,
  0,
  ...string("minecraft:ask_server"),
  0,
])

const numericTree = new Uint8Array([2, 0x00, 1, 1, 0x02, 0, ...string("count"), 3, 3, 0, 0, 0, 1, 0, 0, 0, 10, 0])

describe("brigadier command tree", () => {
  test("reads a literal and an argument node", () => {
    const tree = readCommandTree(new Reader(tinyTree))
    expect(tree.nodes).toHaveLength(3)
    expect(tree.rootIndex).toBe(0)

    const root = tree.nodes[0]
    expect(root.kind).toBe("root")
    expect(root.children).toEqual([1])

    const help = tree.nodes[1]
    if (help.kind !== "literal") throw new Error("expected a literal node")
    expect(help.name).toBe("help")
    expect(help.executable).toBe(true)
    expect(help.children).toEqual([2])
    expect(help.redirect).toBeNull()
    expect(help.restricted).toBe(false)

    const target = tree.nodes[2]
    if (target.kind !== "argument") throw new Error("expected an argument node")
    expect(target.name).toBe("target")
    expect(target.executable).toBe(false)
    expect(target.parser).toEqual({
      id: 5,
      name: "brigadier:string",
      properties: { type: "string", stringType: "singleWord" },
    })
    expect(target.suggestionsType).toBe("minecraft:ask_server")
  })

  test("reads numeric argument bounds", () => {
    const tree = readCommandTree(new Reader(numericTree))
    const count = tree.nodes[1]
    if (count.kind !== "argument") throw new Error("expected an argument node")
    expect(count.parser.properties).toEqual({ type: "number", min: 1, max: 10 })
  })

  test("parses literal prefixes", () => {
    const dispatcher = new CommandDispatcher(readCommandTree(new Reader(tinyTree)))

    const help = dispatcher.parse("help")
    expect(help?.node.kind).toBe("literal")
    expect(help?.remaining).toBe("")

    const argument = dispatcher.parse("help player")
    expect(argument?.node.kind).toBe("literal")
    expect(argument?.remaining).toBe("player")

    const slashed = dispatcher.parse("/help")
    expect(slashed?.node.kind).toBe("literal")
    expect(dispatcher.parse("nope")).toBeNull()
  })

  test("suggests literal names and argument placeholders", () => {
    const dispatcher = new CommandDispatcher(readCommandTree(new Reader(tinyTree)))

    expect(dispatcher.suggest("")).toEqual(["help"])
    expect(dispatcher.suggest("h")).toEqual(["help"])
    expect(dispatcher.suggest("help")).toEqual(["help"])
    expect(dispatcher.suggest("help ")).toEqual(["<target>"])
    expect(dispatcher.suggest("/help ")).toEqual(["<target>"])
    expect(dispatcher.suggest("nope ")).toEqual([])
  })
})

const root = (children: number[]): RootCommandNode => ({
  kind: "root",
  index: 0,
  executable: false,
  children,
  redirect: null,
  restricted: false,
})

const literal = (index: number, name: string, children: number[] = []): LiteralCommandNode => ({
  kind: "literal",
  index,
  executable: children.length === 0,
  children,
  redirect: null,
  restricted: false,
  name,
})

const argument = (
  index: number,
  name: string,
  parserId: number,
  properties: ArgumentProperties | null = null,
  children: number[] = [],
): ArgumentCommandNode => ({
  kind: "argument",
  index,
  executable: children.length === 0,
  children,
  redirect: null,
  restricted: false,
  name,
  parser: { id: parserId, name: argumentParserName(parserId) ?? "unknown", properties },
  suggestionsType: null,
})

const tree = (nodes: CommandTree["nodes"]): CommandTree => ({ nodes, rootIndex: 0 })

describe("argument value parsing", () => {
  test("parses a literal followed by a string argument", () => {
    const dispatcher = new CommandDispatcher(
      tree([
        root([1]),
        literal(1, "say", [2]),
        argument(2, "message", 5, { type: "string", stringType: "singleWord" }),
      ]),
    )
    const match = dispatcher.match("say hello")

    expect(match?.node.kind).toBe("argument")
    expect(match?.args).toEqual({ message: "hello" })
    expect(
      match?.matchedArguments.map(({ node, value, start, end }) => ({ name: node.name, value, start, end })),
    ).toEqual([{ name: "message", value: "hello", start: 4, end: 9 }])
    expect(match?.remaining).toBe("")
    expect(dispatcher.match("nope hello")).toBeNull()
  })

  test("tracks signable message ranges in slashless command offsets", () => {
    const dispatcher = new CommandDispatcher(
      tree([root([1]), literal(1, "msg", [2]), argument(2, "targets", 7, null, [3]), argument(3, "message", 20)]),
    )
    const match = dispatcher.match("/msg Bob hello there")

    expect(
      match?.matchedArguments.map(({ node, value, start, end }) => ({
        name: node.name,
        parser: node.parser.name,
        value,
        start,
        end,
      })),
    ).toEqual([
      { name: "targets", parser: "minecraft:game_profile", value: "Bob", start: 5, end: 8 },
      { name: "message", parser: "minecraft:message", value: "hello there", start: 9, end: 20 },
    ])

    const spaced = dispatcher.match("/ msg Bob hello there")
    expect(spaced?.matchedArguments.at(-1)).toMatchObject({ start: 10, end: 21 })
  })

  test("converts packet command nodes into a dispatcher tree", () => {
    const converted = commandTreeFromPacket({
      rootIndex: 0,
      nodes: [
        {
          flags: 0,
          executable: false,
          restricted: false,
          children: [1],
          redirect: null,
          type: 0,
          name: "",
          parser: null,
          suggestions: null,
        },
        {
          flags: 4,
          executable: true,
          restricted: false,
          children: [],
          redirect: null,
          type: 2,
          name: "message",
          parser: {
            type: 20,
            min: null,
            max: null,
            stringType: 0,
            single: false,
            playersOnly: false,
            allowsMultiple: false,
            identifier: "",
          },
          suggestions: null,
        },
      ],
    })

    const node = converted.nodes[1]
    expect(node?.kind).toBe("argument")
    if (node?.kind !== "argument") throw new Error("expected an argument node")
    expect(node.parser.name).toBe("minecraft:message")
  })

  test("greedy and quotable strings consume the right amount", () => {
    const greedy = argument(1, "text", 5, { type: "string", stringType: "greedyPhrase" })
    const quoted = argument(1, "text", 5, { type: "string", stringType: "quotablePhrase" })

    expect(parseArgumentValue(greedy, "one two  three")).toEqual({ value: "one two  three", remaining: "" })
    expect(parseArgumentValue(quoted, '"one two" three')).toEqual({ value: "one two", remaining: " three" })
    expect(parseArgumentValue(quoted, "plain word")).toEqual({ value: "plain", remaining: " word" })
    expect(parseArgumentValue(quoted, '"unterminated')).toBeNull()
  })

  test("rejects numbers outside their bounds", () => {
    const count = argument(1, "count", 3, { type: "number", min: 1, max: 10 })
    expect(parseArgumentValue(count, "5")).toEqual({ value: 5, remaining: "" })
    expect(parseArgumentValue(count, "1")).toEqual({ value: 1, remaining: "" })
    expect(parseArgumentValue(count, "10")).toEqual({ value: 10, remaining: "" })
    expect(parseArgumentValue(count, "0")).toBeNull()
    expect(parseArgumentValue(count, "11")).toBeNull()
    expect(parseArgumentValue(count, "1.5")).toBeNull()

    const tick = argument(1, "tick", 4, { type: "number", min: 0n })
    expect(parseArgumentValue(tick, "9007199254740993")).toEqual({ value: 9007199254740993n, remaining: "" })
    expect(parseArgumentValue(tick, "-1")).toBeNull()
  })

  test("parses positions, ranges, time and gamemodes", () => {
    const vec3 = argument(1, "pos", 10)
    expect(parseArgumentValue(vec3, "~1 2.5 ^3")).toEqual({
      value: { x: 1, y: 2.5, z: 3, relative: [true, false, false], local: true },
      remaining: "",
    })

    const blockPos = argument(1, "pos", 8)
    expect(parseArgumentValue(blockPos, "1 2 3")).toEqual({
      value: { x: 1, y: 2, z: 3, relative: [false, false, false], local: false },
      remaining: "",
    })
    expect(parseArgumentValue(blockPos, "1 2")).toBeNull()

    const range = argument(1, "range", 39)
    expect(parseArgumentValue(range, "1..10")).toEqual({ value: { min: 1, max: 10 }, remaining: "" })
    expect(parseArgumentValue(range, "3")).toEqual({ value: { min: 3, max: 3 }, remaining: "" })
    expect(parseArgumentValue(range, "10..1")).toBeNull()

    const time = argument(1, "time", 43, { type: "time", min: 0 })
    expect(parseArgumentValue(time, "2s")).toEqual({ value: 40, remaining: "" })
    expect(parseArgumentValue(time, "-1")).toBeNull()

    const gamemode = argument(1, "mode", 42)
    expect(parseArgumentValue(gamemode, "creative")).toEqual({ value: "creative", remaining: "" })
    expect(parseArgumentValue(gamemode, "flying")).toBeNull()
  })

  test("filters parser suggestions and skips invalid literals", () => {
    const dispatcher = new CommandDispatcher(
      tree([
        root([1, 2, 3]),
        literal(1, "say", [4]),
        literal(2, "stop"),
        argument(3, "flag", 0),
        argument(4, "text", 5, { type: "string", stringType: "greedyPhrase" }),
      ]),
    )

    expect(dispatcher.suggest("s")).toEqual(["say", "stop"])
    expect(dispatcher.suggest("say ")).toEqual(["<text>"])
    expect(dispatcher.suggest("say hello wor")).toEqual([])
    expect(dispatcher.suggest("tr")).toEqual(["true"])
  })
})

describe("CommandRegistry", () => {
  const registry = new CommandRegistry(
    tree([
      root([1, 2]),
      literal(1, "count", [3]),
      literal(2, "help"),
      argument(3, "amount", 3, { type: "number", min: 1, max: 10 }),
    ]),
  )

  test("parses full input", () => {
    const match = registry.parse("/count 5")
    expect(match?.node.kind).toBe("argument")
    expect(match?.args).toEqual({ amount: 5 })
    expect(match?.remaining).toBe("")
  })

  test("validates required arguments and extra input", () => {
    expect(registry.validate("help").ok).toBe(true)
    expect(registry.validate("count 5").ok).toBe(true)

    const missing = registry.validate("count")
    expect(missing.ok).toBe(false)
    if (!missing.ok) expect(missing.reason).toContain("<amount>")

    const extra = registry.validate("count 5 nope")
    expect(extra.ok).toBe(false)
    if (!extra.ok) expect(extra.reason).toContain("unexpected input")

    expect(registry.validate("unknown").ok).toBe(false)
  })

  test("completes and respects the limit", () => {
    expect(registry.complete("")).toEqual(["count", "help"])
    expect(registry.complete("c")).toEqual(["count"])
    expect(registry.complete("count ", 1)).toHaveLength(1)
  })
})

describe("redirects, selectors and offsets", () => {
  const literal = (
    index: number,
    name: string,
    children: number[],
    redirect: number | null = null,
  ): LiteralCommandNode => ({
    kind: "literal",
    index,
    name,
    executable: false,
    children,
    redirect,
    restricted: false,
  })
  const messageArg = (index: number): ArgumentCommandNode => ({
    kind: "argument",
    index,
    name: "message",
    executable: true,
    children: [],
    redirect: null,
    restricted: false,
    parser: { id: 20, name: "minecraft:message", properties: null },
    suggestionsType: null,
  })
  const root: RootCommandNode = {
    kind: "root",
    index: 0,
    executable: false,
    children: [1, 2],
    redirect: null,
    restricted: false,
  }
  // root -> execute -> run (redirect to root), root -> say -> message
  const tree: CommandTree = {
    rootIndex: 0,
    nodes: [root, literal(1, "say", [3]), literal(2, "execute", [4]), messageArg(3), literal(4, "run", [], 0)],
  }
  const dispatcher = new CommandDispatcher(tree)

  test("follows redirect nodes when matching", () => {
    const matched = dispatcher.match("execute run say hello world")
    expect(matched?.args.message).toBe("hello world")
    const arg = matched?.matchedArguments.find((a) => a.node.name === "message")
    expect("execute run say hello world".slice(arg!.start, arg!.end)).toBe("hello world")
  })

  test("matched offsets slice the original input, slash included", () => {
    const matched = dispatcher.match("/say hi there")
    const arg = matched?.matchedArguments[0]
    expect("/say hi there".slice(arg!.start, arg!.end)).toBe("hi there")
    expect(dispatcher.match("")).toBeNull()
  })

  test("entity selectors keep quoted values with spaces intact", () => {
    const entityNode: ArgumentCommandNode = {
      ...messageArg(9),
      name: "target",
      parser: { id: 6, name: "minecraft:entity", properties: { type: "entity", single: false, playersOnly: false } },
    }
    const parsed = parseArgumentValue(entityNode, '@a[name="John Doe"] hello')
    expect(parsed?.value).toBe('@a[name="John Doe"]')
    expect(parsed?.remaining).toBe(" hello")
    expect(parseArgumentValue(entityNode, "1 2 3")).toBeNull()
  })

  test("suggestions go through redirects", () => {
    expect(dispatcher.suggest("execute run s")).toEqual(["say"])
  })
})
