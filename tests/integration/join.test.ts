import { describe, expect, test } from "bun:test"
import { ClickMode, createBot, Items } from "dripleaf"
import { waitForEvent } from "../wait-for"

const enabled = process.env.DRIPLEAF_INTEGRATION === "1"
const host = process.env.MC_HOST ?? "127.0.0.1"
const port = Number(process.env.MC_PORT ?? 25565)

describe.skipIf(!enabled)("real server", () => {
  test(
    "joins, changes dimension, and reconnects on the same bot",
    async () => {
      const bot = createBot({
        host,
        port,
        username: "DripleafSmoke",
        connectTimeout: 10_000,
        physics: "disabled",
      })
      const spawns: number[] = []
      const packetErrors: string[] = []
      bot.on("spawn", ({ entityId }) => spawns.push(entityId))
      bot.on("death", () => bot.respawn())
      bot.on("packetError", ({ state, id, error }) => packetErrors.push(`${state} ${id}: ${error.message}`))

      try {
        await Promise.all([waitForEvent(bot, "position", 10_000), bot.connect()])
        if (bot.dead) {
          const back = waitForEvent(bot, "position", 10_000)
          bot.respawn()
          await back
        }
        expect(spawns).toHaveLength(1)
        expect(spawns[0]).toBeGreaterThan(0)
        const player = bot.player
        expect(player).toBeDefined()
        expect(player).toBe(bot.entities.get(bot.entityId!))
        expect(player?.uuid).toBe(bot.profile?.uuid)
        expect(bot.state).toBe("play")
        expect(bot.dimension.name).toBe("minecraft:overworld")
        expect(bot.world.minY).toBe(-64)

        const stone = Items.byName["stone"]?.id
        if (stone === undefined) throw new Error("stone item is missing")
        const given = new Promise<void>((resolve, reject) => {
          const cleanup = () => bot.off("playerInventory", check).off("slot", check).off("inventory", check)
          const timer = setTimeout(() => {
            cleanup()
            reject(new Error("timed out waiting for given item"))
          }, 10_000)
          const check = () => {
            const item = bot.inventory.slots[36]
            if (item?.id !== stone || item.count !== 3) return
            clearTimeout(timer)
            cleanup()
            resolve()
          }
          bot.on("playerInventory", check).on("slot", check).on("inventory", check)
        })
        bot.chat("/item replace entity @s hotbar.0 with minecraft:stone 3")
        await given
        bot.inventory.click(36, ClickMode.Left)
        bot.inventory.click(37, ClickMode.Left)
        expect(bot.inventory.cursor).toBeNull()
        expect(bot.inventory.slots[36]).toBeNull()
        expect(bot.inventory.slots[37]).toMatchObject({ id: stone, count: 3 })

        const waitServerHotbar = async (condition: string) => {
          const deadline = Date.now() + 10_000
          while (Date.now() < deadline) {
            const marker = waitForEvent(bot, "message", 500).catch(() => null)
            bot.chat(`/execute ${condition} run tellraw @s {"text":"DRIPLEAF_SERVER_OK"}`)
            const seen = await marker
            if (seen && JSON.stringify(seen).includes("DRIPLEAF_SERVER_OK")) return
          }
          throw new Error(`server never satisfied: ${condition}`)
        }
        await waitServerHotbar("if items entity @s hotbar.1 minecraft:stone")

        const oldY = bot.position.y
        const confirmed = waitForEvent(bot, "position", 10_000)
        bot.chat("/execute if items entity @s hotbar.1 minecraft:stone run tp @s ~ ~1 ~")
        expect((await confirmed).y).toBe(oldY + 1)

        bot.inventory.click(37, ClickMode.Left)
        bot.inventory.drag([38, 39], "Right")
        expect(bot.inventory.slots[38]).toMatchObject({ id: stone, count: 1 })
        expect(bot.inventory.slots[39]).toMatchObject({ id: stone, count: 1 })
        expect(bot.inventory.cursor).toMatchObject({ id: stone, count: 1 })
        await waitServerHotbar(
          "if items entity @s hotbar.2 minecraft:stone if items entity @s hotbar.3 minecraft:stone",
        )
        const dragY = bot.position.y
        const dragConfirmed = waitForEvent(bot, "position", 10_000)
        bot.chat(
          "/execute if items entity @s hotbar.2 minecraft:stone if items entity @s hotbar.3 minecraft:stone run tp @s ~ ~1 ~",
        )
        expect((await dragConfirmed).y).toBe(dragY + 1)

        const respawn = waitForEvent(bot, "respawn", 10_000)
        bot.chat("/execute in minecraft:the_nether run tp @s 0 100 0")
        expect((await respawn).worldState.name).toBe("minecraft:the_nether")
        expect(bot.player).toBe(player)
        expect(bot.world.minY).toBe(0)
        expect(bot.world.height).toBe(256)
        expect(bot.physics.fastLava).toBe(true)

        bot.quit()
        await Promise.all([waitForEvent(bot, "position", 10_000), bot.connect()])
        expect(spawns).toHaveLength(2)
        expect(spawns[1]).toBeGreaterThan(0)
        expect(bot.player).toBeDefined()
        expect(bot.player).not.toBe(player)
        expect(bot.state).toBe("play")
        expect(["minecraft:overworld", "minecraft:the_nether"]).toContain(bot.dimension.name)
        expect(bot.world.height).toBe(bot.dimension.height)

        if (bot.dimension.name === "minecraft:the_nether") {
          const returnToOverworld = waitForEvent(bot, "respawn", 10_000)
          bot.chat("/execute in minecraft:overworld run tp @s 0 100 0")
          expect((await returnToOverworld).worldState.name).toBe("minecraft:overworld")
        }
        expect(bot.world.minY).toBe(-64)
        expect(bot.world.height).toBe(384)
        expect(bot.physics.fastLava).toBe(false)
        expect(packetErrors).toEqual([])
      } finally {
        bot.quit()
      }
    },
    { timeout: 45_000 },
  )
})
