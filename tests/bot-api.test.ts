import { describe, expect, test } from "bun:test"
import { Bot } from "../packages/bot/src/bot"
import { ClickMode } from "../packages/bot/src/containers"
import { Items } from "@dripleaf/protocol"

describe("bot inventory API", () => {
  test("finds items by name in storage and returns the click slot", () => {
    const bot = new Bot({ host: "localhost", physics: false })
    const stack = { id: Items.byName.stone!.id, count: 1, patch: { added: new Map(), removed: new Set<number>() } }
    bot.inventory.slots[5] = stack
    expect(bot.inventory.find("stone")).toBeUndefined()
    bot.inventory.slots[36] = stack
    expect(bot.inventory.find("minecraft:stone")).toEqual({ slot: 36, stack })
  })

  test("uses typed inventory clicks and rejects compound quick-craft clicks", () => {
    const bot = new Bot({ host: "localhost", username: "InventoryBot", physics: false })
    const sent: { name: string; data: unknown }[] = []
    bot.connection.send = (packet) => sent.push({ name: packet.name, data: packet.data })

    bot.inventory.click(0, ClickMode.Clone)

    expect(sent[0]?.name).toBe("container_click")
    expect(sent[0]?.data).toMatchObject({ mode: 3, button: 2 })
    expect(() => bot.inventory.click(0, ClickMode.Drag)).toThrow("use dragSlots")
  })

  test("sends quick-craft through inventory.drag", () => {
    const bot = new Bot({ host: "localhost", username: "DragBot", physics: false })
    const sent: { name: string; data: unknown }[] = []
    bot.connection.send = (packet) => sent.push({ name: packet.name, data: packet.data })

    const clicks = bot.inventory.drag([9, 10], "Right")

    expect(clicks).toHaveLength(4)
    expect(sent).toHaveLength(4)
    expect(sent.every((packet) => packet.name === "container_click")).toBe(true)
    expect(sent.map((packet) => (packet.data as { mode: number }).mode)).toEqual([5, 5, 5, 5])
  })

  test("exposes item definitions and protects replacement windows from stale handles", () => {
    const bot = new Bot({ host: "localhost", username: "WindowBot", physics: false })
    bot.inventory.slots[36] = { id: Items.byName.stone!.id, count: 1, patch: { added: new Map(), removed: new Set() } }
    expect(bot.inventory.held?.item.name).toBe("stone")
    expect(bot.window).toBeUndefined()

    bot.events.emit("openScreen", { containerId: 4, menuType: 0, title: "Chest" })
    const oldWindow = bot.window!
    expect(bot.window).toBe(oldWindow)
    bot.events.emit("openScreen", { containerId: 4, menuType: 0, title: "Replacement chest" })
    expect(() => oldWindow.click(0, ClickMode.Left)).toThrow("window is no longer active")
    oldWindow.close()
    expect(bot.window?.containerId).toBe(4)
    bot.events.emit("containerClose", { containerId: 4 })
    expect(bot.window).toBeUndefined()
  })

  test("inventory views map existing player slots", () => {
    const bot = new Bot({ host: "localhost", username: "InventoryViews", physics: false })
    const items = Array.from({ length: 46 }, (_, id) => ({
      id,
      count: 1,
      patch: { added: new Map(), removed: new Set<number>() },
    }))
    bot.inventory.slots = items
    expect(bot.inventory.hotbar.map((item) => item?.id)).toEqual([36, 37, 38, 39, 40, 41, 42, 43, 44])
    expect(Object.fromEntries(Object.entries(bot.inventory.armor).map(([slot, item]) => [slot, item?.id]))).toEqual({
      boots: 8,
      leggings: 7,
      chestplate: 6,
      helmet: 5,
    })
    expect(bot.inventory.offhand?.id).toBe(45)
  })
})
