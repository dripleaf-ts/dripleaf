import { describe, expect, test } from "bun:test"
import {
  chatToAnsi,
  chatToPlain,
  chatToSegments,
  chatToStrings,
  formatTranslation,
  hasTranslation,
  translate,
  type ChatComponent,
} from "@dripleaf/protocol"

describe("language table", () => {
  test("formats %s, %d, positional and escaped placeholders", () => {
    expect(translate("chat.type.text", ["Alice", "hello"])).toBe("<Alice> hello")
    expect(formatTranslation("%d%% of %s and %1$s", [7, "days"])).toBe("7% of days and 7")
    expect(translate("book.pageIndicator", [2, 9])).toBe("Page 2 of 9")
    expect(formatTranslation("%2$s then %1$s", ["a", "b"])).toBe("b then a")
  })

  test("unknown keys keep the old key-plus-args behavior", () => {
    expect(hasTranslation("no.such.key")).toBe(false)
    expect(translate("no.such.key", ["one", 2])).toBe("no.such.key one 2")
  })

  test("missing arguments render as empty text", () => {
    expect(translate("chat.type.text", ["only"])).toBe("<only> ")
  })
})

describe("chat components", () => {
  test("handles strings, nested extras and arrays", () => {
    const component: ChatComponent = [
      "a",
      { text: "b", extra: ["c", { text: "d", extra: [{ text: "e" }] }] },
      { text: "f" },
    ]
    expect(chatToPlain(component)).toBe("abcdef")
    expect(chatToStrings(component)).toEqual(["a", "b", "c", "d", "e", "f"])
  })

  test("translates with styled arguments", () => {
    const component: ChatComponent = {
      translate: "chat.type.text",
      color: "yellow",
      with: [
        { text: "Alice", color: "red", bold: true },
        { text: "hi", italic: true },
      ],
      extra: [{ text: "!", underlined: true }],
    }
    expect(chatToPlain(component)).toBe("<Alice> hi!")

    const segments = chatToSegments(component)
    expect(segments.map((s) => s.text).join("")).toBe("<Alice> hi!")
    expect(segments.find((s) => s.text === "Alice")?.style).toEqual({ color: "red", bold: true })
    expect(segments.find((s) => s.text === "hi")?.style).toEqual({ color: "yellow", italic: true })
    expect(segments.find((s) => s.text === "!")?.style).toEqual({ color: "yellow", underlined: true })
  })

  test("uses fallback when a translation is unavailable", () => {
    expect(chatToPlain({ translate: "no.such.key", fallback: "Hi %s", with: ["there"] })).toBe("Hi there")
    const component = { translate: "no.such.key", fallback: "%s", with: [9007199254740993n], bold: 1n }
    expect(chatToSegments(component as unknown as ChatComponent)).toMatchObject([
      { text: "9007199254740993", style: { bold: true } },
    ])
    expect(chatToPlain({ translate: "no.such.key", with: ["a", "b"] })).toBe("no.such.key a b")
  })

  test("renders keybind, score, selector and nbt components", () => {
    expect(chatToPlain({ keybind: "key.forward" })).toBe("Walk Forward")
    expect(chatToPlain({ keybind: "unbound" })).toBe("unbound")
    expect(chatToPlain({ score: { name: "Alice", objective: "kills", value: 3 } })).toBe("3")
    expect(chatToPlain({ score: { fallback: "?" } })).toBe("?")
    expect(chatToPlain({ selector: "@a", fallback: "Nobody" })).toBe("Nobody")
    expect(chatToPlain({ nbt: "SelectedItem.tag.display.Name", fallback: "Nothing" })).toBe("Nothing")
  })

  test("emits ansi colors and formatting", () => {
    expect(chatToAnsi({ text: "hi", color: "red", bold: true })).toBe("\x1b[38;2;255;85;85;1mhi\x1b[0m")
    expect(chatToAnsi({ text: "x", color: "#0a14ff", italic: true })).toBe("\x1b[38;2;10;20;255;3mx\x1b[0m")
    expect(chatToAnsi({ text: "u", underlined: true, strikethrough: true, obfuscated: true })).toBe(
      "\x1b[4;5;9mu\x1b[0m",
    )
    expect(chatToAnsi(["plain", { text: "!", color: "gold" }])).toBe("plain\x1b[38;2;255;170;0m!\x1b[0m")
  })

  test("styles cancel explicitly", () => {
    expect(chatToAnsi({ text: "a", bold: true, extra: [{ text: "b", bold: false }] })).toBe("\x1b[1ma\x1b[0mb")
  })

  test("null and unknown shapes are safe", () => {
    expect(chatToPlain(null)).toBe("")
    expect(chatToPlain(undefined)).toBe("")
    expect(chatToPlain({})).toBe("")
    expect(chatToPlain(42 as unknown as ChatComponent)).toBe("")
  })
})
