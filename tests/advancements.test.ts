import { describe, expect, test } from "bun:test"
import { Advancements, type AdvancementInfo } from "../packages/bot/src/advancements"

const icon = { id: 0, count: 1, patch: { added: new Map<number, unknown>(), removed: new Set<number>() } }

const advancement = (
  id: string,
  parentId: string | null,
  requirements: string[][],
  display = false,
): AdvancementInfo => ({
  id,
  parentId,
  display: display
    ? {
        title: id,
        description: id,
        icon,
        frame: 0,
        showToast: true,
        hidden: false,
        background: null,
      }
    : null,
  requirements,
  sendsTelemetryEvent: false,
  x: 0,
  y: 0,
})

describe("advancement updates", () => {
  test("adds, changes and removes advancements", () => {
    const state = new Advancements()
    state.handleUpdate({
      reset: false,
      added: [
        advancement("minecraft:story/root", null, [["a"]], true),
        advancement("minecraft:story/mine", "minecraft:story/root", [["b"]]),
      ],
      removed: [],
      progress: [],
      showAdvancements: true,
    })
    expect(state.advancement("minecraft:story/mine")?.parentId).toBe("minecraft:story/root")
    expect(state.showAdvancements).toBe(true)

    state.handleUpdate({
      reset: false,
      added: [advancement("minecraft:story/mine", "minecraft:story/root", [["b", "c"]])],
      removed: ["minecraft:story/root"],
      progress: [],
      showAdvancements: false,
    })
    expect(state.advancement("minecraft:story/root")).toBeUndefined()
    expect(state.advancement("minecraft:story/mine")?.requirements).toEqual([["b", "c"]])
    expect(state.showAdvancements).toBe(false)
  })

  test("reset wipes everything", () => {
    const state = new Advancements()
    state.handleUpdate({
      reset: false,
      added: [advancement("root", null, [["a"]], true)],
      removed: [],
      progress: [],
      showAdvancements: true,
    })
    state.handleUpdate({ reset: true, added: [], removed: [], progress: [], showAdvancements: false })
    expect(state.advancement("root")).toBeUndefined()
    expect(state.tabs).toEqual([])
  })
})

describe("advancement progress", () => {
  const twoGroups = [["a"], ["b"]]

  test("completes only when every requirement group has a finished criterion", () => {
    const state = new Advancements()
    state.handleUpdate({
      reset: false,
      added: [advancement("x", null, twoGroups)],
      removed: [],
      progress: [],
      showAdvancements: false,
    })
    expect(state.completed("x")).toBe(false)

    state.handleUpdate({
      reset: false,
      added: [],
      removed: [],
      progress: [
        {
          id: "x",
          criteria: [
            { name: "a", date: 1n },
            { name: "b", date: null },
          ],
        },
      ],
      showAdvancements: false,
    })
    expect(state.completed("x")).toBe(false)
    expect(state.progressOf("x")?.criteria.get("a")).toBe(1n)

    state.handleUpdate({
      reset: false,
      added: [],
      removed: [],
      progress: [{ id: "x", criteria: [{ name: "b", date: 2n }] }],
      showAdvancements: false,
    })
    expect(state.completed("x")).toBe(true)
  })

  test("tracks the selected tab and lists root tabs", () => {
    const state = new Advancements()
    state.handleUpdate({
      reset: false,
      added: [advancement("root", null, [["a"]], true), advancement("child", "root", [["b"]])],
      removed: [],
      progress: [],
      showAdvancements: true,
    })
    state.handleTab({ tab: "root" })
    expect(state.currentTab).toBe("root")
    expect(state.tabs).toEqual(["root"])

    state.handleTab({ tab: null })
    expect(state.currentTab).toBeNull()
  })
})
