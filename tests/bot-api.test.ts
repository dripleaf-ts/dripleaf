import { describe, expect, test } from "bun:test"
import { Bot } from "../packages/bot/src/bot"
import { ClickMode } from "../packages/bot/src/containers"

describe("bot inventory API", () => {
  test("maps numeric creative clone clicks and rejects compound quick-craft clicks", () => {
    const bot = new Bot({ host: "localhost", username: "InventoryBot", physics: false })
    const sent: { name: string; data: unknown }[] = []
    bot.connection.send = (packet) => sent.push({ name: packet.name, data: packet.data })

    bot.clickSlot(0, 0, 3)

    expect(sent[0]?.name).toBe("container_click")
    expect(sent[0]?.data).toMatchObject({ mode: 3, button: 2 })
    expect(() => bot.clickSlot(0, 0, 5)).toThrow("use dragSlots")
    expect(() => bot.clickSlotWithMode(0, ClickMode.Drag)).toThrow("use dragSlots")
  })

  test("sends quick-craft through dragSlots", () => {
    const bot = new Bot({ host: "localhost", username: "DragBot", physics: false })
    const sent: { name: string; data: unknown }[] = []
    bot.connection.send = (packet) => sent.push({ name: packet.name, data: packet.data })

    const clicks = bot.dragSlots([9, 10], "Right")

    expect(clicks).toHaveLength(4)
    expect(sent).toHaveLength(4)
    expect(sent.every((packet) => packet.name === "container_click")).toBe(true)
    expect(sent.map((packet) => (packet.data as { mode: number }).mode)).toEqual([5, 5, 5, 5])
  })
})
