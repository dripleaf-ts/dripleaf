import { describe, expect, test } from "bun:test"
import { Bot } from "../packages/bot/src/bot"
import { ClickMode } from "../packages/bot/src/containers"
import { Items } from "@dripleaf/protocol"

describe("bot inventory API", () => {
  test("uses typed inventory clicks and rejects compound quick-craft clicks", () => {
    const bot = new Bot({ host: "localhost", username: "InventoryBot", physics: "disabled" })
    const sent: { name: string; data: unknown }[] = []
    bot.connection.send = (packet) => sent.push({ name: packet.name, data: packet.data })

    bot.inventory.click(0, ClickMode.Clone)

    expect(sent[0]?.name).toBe("container_click")
    expect(sent[0]?.data).toMatchObject({ mode: 3, button: 2 })
    expect(() => bot.inventory.click(0, ClickMode.Drag)).toThrow("use dragSlots")
  })

  test("sends quick-craft through inventory.drag", () => {
    const bot = new Bot({ host: "localhost", username: "DragBot", physics: "disabled" })
    const sent: { name: string; data: unknown }[] = []
    bot.connection.send = (packet) => sent.push({ name: packet.name, data: packet.data })

    const clicks = bot.inventory.drag([9, 10], "Right")

    expect(clicks).toHaveLength(4)
    expect(sent).toHaveLength(4)
    expect(sent.every((packet) => packet.name === "container_click")).toBe(true)
    expect(sent.map((packet) => (packet.data as { mode: number }).mode)).toEqual([5, 5, 5, 5])
  })

  test("exposes item definitions and protects replacement windows from stale handles", () => {
    const bot = new Bot({ host: "localhost", username: "WindowBot", physics: "disabled" })
    bot.inventory.slots[36] = { id: Items.byName.stone!.id, count: 1, patch: { added: new Map(), removed: new Set() } }
    expect(bot.inventory.held?.item.name).toBe("stone")
    expect(bot.window).toBeUndefined()

    bot.openContainer = { containerId: 4, menuType: 0, title: "Chest" }
    const oldWindow = bot.window!
    bot.openContainer = { containerId: 4, menuType: 0, title: "Replacement chest" }
    expect(() => oldWindow.click(0, ClickMode.Left)).toThrow("window is no longer active")
    oldWindow.close()
    expect(bot.window?.containerId).toBe(4)
  })
})
