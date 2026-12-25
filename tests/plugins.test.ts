import { describe, expect, test } from "bun:test"
import { OfflineAuth, createBot, type Bot } from "dripleaf"
import { Client } from "@dripleaf/client"

const offline = { host: "localhost", auth: new OfflineAuth("PluginBot") }

describe("plugins", () => {
  test("loads a configured function after bot setup and removes its listeners on unload", () => {
    const seen: string[] = []
    const monitor =
      ({ prefix }: { prefix: string }) =>
      (bot: Bot) =>
        bot.on("keepAlive", ({ id }) => {
          expect(bot.world.height).toBeGreaterThan(0)
          seen.push(`${prefix}${id}`)
        })

    const plugin = monitor({ prefix: "keepalive: " })
    const bot = createBot({ ...offline, plugins: [plugin] })
    bot.events.emit("keepAlive", { id: 42n })
    expect(bot.plugins).toEqual([plugin])
    expect(bot.unloadPlugin(plugin)).toBe(true)
    bot.events.emit("keepAlive", { id: 43n })
    expect(seen).toEqual(["keepalive: 42"])
    expect(bot.unloadPlugin(plugin)).toBe(false)
    bot.quit()
  })

  test("infers the bot for inline functions and identifies plugins by reference", () => {
    const bot = createBot(offline)
    bot.use((host) =>
      host.on("keepAlive", ({ id }) => {
        expect(id).toBe(1n)
        expect(host.world.height).toBeGreaterThan(0)
      }),
    )
    const factory = () => function plugin() {}
    const first = factory()
    const second = factory()
    bot.use([first, second])
    expect(() => bot.use(first)).toThrow("already loaded")
    expect(bot.plugins).toHaveLength(3)
    bot.events.emit("keepAlive", { id: 1n })
    bot.quit()
  })

  test("rolls back failed setup and earlier plugins in the batch", () => {
    const calls: string[] = []
    const keepAlive = () => calls.push("listener")
    const plugins = [
      (host: Client) => {
        host.once("keepAlive", keepAlive)
        return () => calls.push("cleanup")
      },
      (host: Client) => {
        host.on("keepAlive", keepAlive)
        throw new Error("setup failed")
      },
    ]
    const client = new Client(offline)
    expect(() => client.use(plugins)).toThrow("setup failed")
    expect(client.plugins).toHaveLength(0)
    client.events.emit("keepAlive", { id: 1n })
    expect(calls).toEqual(["cleanup"])
    expect(() => new Client({ ...offline, plugins })).toThrow("setup failed")
    expect(() => createBot({ ...offline, plugins })).toThrow("setup failed")
    client.quit()
  })

  test("reports a throwing cleanup after removing plugin listeners", () => {
    const errors: unknown[] = []
    const bot = createBot(offline)
    bot.on("pluginError", ({ error }) => errors.push(error))
    const plugin = (host: Bot) => {
      host.on("keepAlive", () => {
        throw new Error("listener leaked")
      })
      return () => {
        throw new Error("cleanup failed")
      }
    }
    bot.use(plugin)
    expect(bot.unloadPlugin(plugin)).toBe(true)
    bot.events.emit("keepAlive", { id: 1n })
    expect(errors).toEqual([new Error("cleanup failed")])
    bot.quit()
  })

  test("a throwing listener does not stop the next one", () => {
    const bot = createBot(offline)
    const events: string[] = []
    bot.on("pluginError", ({ event }) => events.push(event))
    bot.on("keepAlive", () => {
      throw new Error("bad listener")
    })
    bot.on("keepAlive", () => events.push("next listener"))
    bot.events.emit("keepAlive", { id: 1n })
    expect(events).toEqual(["keepAlive", "next listener"])
    bot.quit()
  })
})
