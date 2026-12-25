import { describe, expect, test } from "bun:test"
import { OfflineAuth } from "../packages/auth/src/index"
import { Bot } from "../packages/bot/src/bot"

describe("bot connection state", () => {
  test("batches movement controls while keeping sprint transitions", () => {
    const bot = new Bot({ host: "localhost", auth: new OfflineAuth("MovementBot"), physics: "disabled" })
    const sent: unknown[] = []
    bot.connection.send = (packet: unknown) => sent.push(packet)

    bot.movement.setControls({ forward: true, sprint: true, sneak: true })
    expect(bot.controls).toMatchObject({ forward: true, sprint: true, sneak: true })
    expect(sent).toHaveLength(1)

    sent.length = 0
    bot.movement.clearControls()
    expect(bot.controls).toMatchObject({ forward: false, sprint: false, sneak: false })
    expect(sent).toHaveLength(1)
  })

  test("clears state from an earlier connection before reconnecting", () => {
    const bot = new Bot({ host: "localhost", auth: new OfflineAuth("LifecycleBot"), physics: "disabled" })
    bot.inventory.windows.set(3, [])
    bot.inventory.stateIds.set(3, 7)
    bot.inventory.data.set(3, new Map([[1, 2]]))
    bot.inventory.cursor = { id: 1, count: 1, patch: { added: new Map(), removed: new Set() } }
    bot.inventory.selectedSlot = 4
    bot.scoreboard.objectives.set("old", {
      name: "old",
      displayName: "Old",
      renderType: 0,
      numberFormat: null,
    })
    bot.environment.applyGameEvent({ reason: 1, value: 1 })
    bot.recipeBook.settings.craftingOpen = true
    bot.controls.forward = true
    bot.physics.fallFlying = true
    bot.cameraEntityId = 42
    bot.itemCooldowns.set("old", Date.now() + 10_000)
    bot.dead = true
    bot.commandRegistry = undefined

    bot.events.emit("connect", undefined)

    expect(bot.inventory.windows.size).toBe(0)
    expect(bot.inventory.stateIds.size).toBe(0)
    expect(bot.inventory.data.size).toBe(0)
    expect(bot.inventory.cursor).toBeNull()
    expect(bot.inventory.selectedSlot).toBe(0)
    expect(bot.scoreboard.objectives.size).toBe(0)
    expect(bot.environment.raining).toBe(false)
    expect(bot.recipeBook.settings.craftingOpen).toBe(false)
    expect(bot.controls.forward).toBe(false)
    expect(bot.physics.fallFlying).toBe(false)
    expect(bot.cameraEntityId).toBeNull()
    expect(bot.itemCooldowns.size).toBe(0)
    expect(bot.dead).toBe(false)
    expect(bot.openContainer).toBeUndefined()
  })
})
