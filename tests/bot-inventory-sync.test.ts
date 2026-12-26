import { describe, expect, test } from "bun:test"
import { Bot } from "../packages/bot/src/bot"
import type { ItemStack } from "@dripleaf/protocol"

const stack = (id: number): ItemStack => ({
  id,
  count: 1,
  patch: { added: new Map(), removed: new Set() },
})

describe("authoritative inventory updates", () => {
  test("open window content and slot updates synchronize player inventory", () => {
    const bot = new Bot({ host: "localhost", username: "InventoryBot", physics: "disabled" })
    bot.openContainer = { containerId: 5, menuType: 2, title: "Chest" }
    const slots: (ItemStack | null)[] = Array(63).fill(null)
    slots[27] = stack(1)
    slots[54] = stack(2)
    bot.events.emit("inventory", { windowId: 5, stateId: 7, slots, carriedItem: slots[27] })
    expect(bot.inventory.cursor).toEqual(slots[27])

    expect(bot.inventory.slots[9]).toEqual(stack(1))
    expect(bot.inventory.slots[36]).toEqual(stack(2))
    bot.events.emit("slot", { windowId: 5, stateId: 8, slot: 54, item: stack(3) })
    expect(bot.inventory.slots[36]).toEqual(stack(3))
    expect(bot.inventory.windows.get(5)?.[54]).toEqual(stack(3))
    expect(bot.inventory.stateIds.get(5)).toBe(8)

    bot.events.emit("slot", { windowId: 5, stateId: 9, slot: 0, item: stack(4) })
    expect(bot.inventory.slots[9]).toEqual(stack(1))
  })

  test("player inventory corrections update the open window", () => {
    const bot = new Bot({ host: "localhost", username: "InventoryBot", physics: "disabled" })
    bot.openContainer = { containerId: 5, menuType: 2, title: "Chest" }
    bot.events.emit("inventory", { windowId: 5, stateId: 1, slots: Array(63).fill(null), carriedItem: null })
    bot.events.emit("playerInventory", { slotId: 0, item: stack(1) })
    bot.events.emit("playerInventory", { slotId: 9, item: stack(2) })
    expect(bot.inventory.windows.get(5)?.[54]).toEqual(stack(1))
    expect(bot.inventory.windows.get(5)?.[27]).toEqual(stack(2))

    bot.events.emit("slot", { windowId: 0, stateId: 2, slot: 36, item: stack(3) })
    expect(bot.inventory.windows.get(5)?.[54]).toEqual(stack(3))
    const playerSlots: (ItemStack | null)[] = Array(46).fill(null)
    playerSlots[9] = stack(4)
    playerSlots[36] = stack(5)
    bot.events.emit("inventory", { windowId: 0, stateId: 3, slots: playerSlots, carriedItem: null })
    expect(bot.inventory.windows.get(5)?.[27]).toEqual(stack(4))
    expect(bot.inventory.windows.get(5)?.[54]).toEqual(stack(5))
  })

  test("updates for a non-active window do not replace player inventory", () => {
    const bot = new Bot({ host: "localhost", username: "InventoryBot", physics: "disabled" })
    bot.openContainer = { containerId: 5, menuType: 2, title: "Chest" }
    const slots: (ItemStack | null)[] = Array(63).fill(null)
    slots[54] = stack(1)
    bot.events.emit("inventory", { windowId: 6, stateId: 1, slots, carriedItem: null })
    expect(bot.inventory.slots[36]).toBeNull()
  })
})
