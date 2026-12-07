import { describe, expect, test } from "bun:test"
import { OfflineAuth } from "../packages/auth/src/index"
import { Client } from "../packages/client/src/client"
import { combineCleanups, definePlugin, PluginLoadError, type Plugin } from "../packages/client/src/plugins"
import { createBot, type Bot } from "../packages/bot/src/bot"
import { defineBotPlugin, PlayClientboundKeepAlivePacket, Writer } from "dripleaf"

const offline = { host: "localhost", auth: new OfflineAuth("PluginBot") }

describe("plugin loading", () => {
  test("combined cleanups release every resource once, even after a failure", () => {
    const calls: string[] = []
    const cleanup = combineCleanups(
      () => calls.push("first"),
      () => {
        calls.push("second")
        throw new Error("failed")
      },
      () => calls.push("third"),
    )

    expect(cleanup).toThrow("failed")
    expect(calls).toEqual(["third", "second", "first"])
    expect(cleanup).not.toThrow()
    expect(calls).toHaveLength(3)
  })
  test("infers the bot and typed packet payload in a bot plugin", () => {
    let seen: bigint | undefined
    const plugin = defineBotPlugin("keep-alive", (bot) =>
      bot.listen("packet", (packet) => {
        if (packet instanceof PlayClientboundKeepAlivePacket && bot.world.height > 0) seen = packet.data.id
      }),
    )
    const plugins = [plugin] as const
    const bot = createBot({ ...offline, plugins })
    bot.state = "play"
    const packet = new PlayClientboundKeepAlivePacket({ id: 42n })
    const writer = new Writer().writeVarInt(packet.id)
    packet.write(writer)
    bot.receive(writer.finish())
    expect(seen).toBe(42n)
    bot.quit()
  })

  test("loads an array after the bot exists", () => {
    let sawWorld = false
    let sawPhysics = false
    const plugin: Plugin<Bot> = (bot) => {
      sawWorld = !!bot.world
      sawPhysics = !!bot.physics
    }
    const bot = createBot({ ...offline, plugins: [plugin] })
    expect(sawWorld).toBe(true)
    expect(sawPhysics).toBe(true)
    bot.quit()
  })

  test("exposes ids/metadata and unloads cleanly", () => {
    let cleaned = false
    const plugin = definePlugin({ id: "demo", name: "Demo", version: "1.2.3" }, () => () => {
      cleaned = true
    })
    const bot = createBot({ ...offline, plugins: [plugin] })
    expect(bot.plugins).toHaveLength(1)
    expect(bot.plugins[0]?.id).toBe("demo")
    expect(bot.plugins[0]?.version).toBe("1.2.3")
    expect(bot.unloadPlugin("demo")).toBe(true)
    expect(cleaned).toBe(true)
    expect(bot.unloadPlugin("demo")).toBe(false)
    bot.quit()
  })

  test("unloads a bare function plugin by its original function reference", () => {
    let cleaned = false
    const plugin: Plugin<Bot> = () => () => {
      cleaned = true
    }
    const bot = createBot(offline)
    bot.use(plugin)

    expect(bot.unloadPlugin(plugin)).toBe(true)
    expect(cleaned).toBe(true)
    expect(bot.plugins).toHaveLength(0)
    expect(bot.unloadPlugin(plugin)).toBe(false)
    bot.quit()
  })

  test("rejects duplicate ids and rolls back array loads", () => {
    let firstCleaned = false
    const first = definePlugin("dupe", () => () => {
      firstCleaned = true
    })
    const second = definePlugin("dupe", () => {})
    const bot = createBot(offline)
    expect(() => bot.use([first, second])).toThrow("already loaded")
    expect(firstCleaned).toBe(true)
    expect(bot.plugins).toHaveLength(0)
    bot.quit()
  })

  test("wraps setup failures", () => {
    const plugin = definePlugin("broken", () => {
      throw new Error("nope")
    })
    const bot = createBot(offline)
    expect(() => bot.use(plugin)).toThrow(PluginLoadError)
    bot.quit()
  })

  test("rolls back constructor plugins for both the client and the bot", () => {
    let cleanups = 0
    const plugins = [
      definePlugin("first", () => () => {
        cleanups++
      }),
      definePlugin("broken", () => {
        throw new Error("setup failed")
      }),
    ]

    expect(() => new Client({ ...offline, plugins })).toThrow(PluginLoadError)
    expect(cleanups).toBe(1)
    expect(() => createBot({ ...offline, plugins })).toThrow(PluginLoadError)
    expect(cleanups).toBe(2)
  })

  test("listen returns an unsubscribe helper", () => {
    const bot = createBot(offline)
    let calls = 0
    const stop = bot.listen("keepAlive", () => calls++)
    bot.events.emit("keepAlive", { id: 1n })
    stop()
    bot.events.emit("keepAlive", { id: 2n })
    expect(calls).toBe(1)
    bot.quit()
  })

  test("a throwing listener does not stop the next one", () => {
    const bot = createBot(offline)
    let calls = 0
    let pluginError = ""
    bot.on("pluginError", ({ event }) => {
      pluginError = event
    })
    bot.on("keepAlive", () => {
      throw new Error("bad listener")
    })
    bot.on("keepAlive", () => calls++)
    bot.events.emit("keepAlive", { id: 1n })
    expect(calls).toBe(1)
    expect(pluginError).toBe("keepAlive")
    bot.quit()
  })

  test("a throwing cleanup is reported, not thrown from unload", () => {
    const errors: unknown[] = []
    const bot = createBot(offline)
    bot.on("pluginError", ({ error }) => errors.push(error))
    bot.use(
      definePlugin("bad-cleanup", () => () => {
        throw new Error("cleanup failed")
      }),
    )

    expect(() => bot.unloadPlugin("bad-cleanup")).not.toThrow()
    expect(errors).toHaveLength(1)
    bot.quit()
  })

  test("runs dispose even when plugin cleanup throws and reports both failures", () => {
    const errors: unknown[] = []
    let disposed = false
    const bot = createBot(offline)
    bot.on("pluginError", ({ error }) => errors.push(error))
    bot.use({
      id: "both-cleanups",
      setup: () => {
        return () => {
          throw new Error("cleanup failed")
        }
      },
      dispose: () => {
        disposed = true
        throw new Error("dispose failed")
      },
    })

    expect(() => bot.unloadPlugin("both-cleanups")).not.toThrow()
    expect(disposed).toBe(true)
    expect(errors).toHaveLength(1)
    expect(errors[0]).toBeInstanceOf(AggregateError)
    expect((errors[0] as AggregateError).errors).toHaveLength(2)
    bot.quit()
  })
})
