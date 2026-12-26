import { describe, expect, test } from "bun:test"
import { Client } from "../packages/client/src/client"
import { PlayClientboundSetHealthPacket, PlayClientboundSetExperiencePacket } from "dripleaf"

describe("client event helpers", () => {
  test("waitFor infers payload and cleans up after a matching event", async () => {
    const client = new Client({ host: "localhost" })
    const pending = client.waitFor("health", { predicate: (health) => health.health < 10 })
    client.events.emit("health", { health: 5, food: 20, saturation: 1 })
    expect((await pending).health).toBe(5)
    expect(client.events.listenerCount("health")).toBe(0)
    expect(client.events.listenerCount("end")).toBe(0)
  })

  test("waitFor cleans up on predicate error, timeout, abort, and disconnect", async () => {
    const client = new Client({ host: "localhost" })
    const predicateError = new Error("predicate")
    const failedPredicate = client.waitFor("health", {
      predicate: () => {
        throw predicateError
      },
    })
    client.events.emit("health", { health: 20, food: 20, saturation: 1 })
    await expect(failedPredicate).rejects.toBe(predicateError)
    await expect(client.waitFor("health", { timeout: 1 })).rejects.toThrow("timed out")
    const controller = new AbortController()
    const aborted = client.waitFor("health", { signal: controller.signal })
    controller.abort()
    await expect(aborted).rejects.toThrow("aborted")
    const disconnected = client.waitFor("health")
    client.events.emit("end", {})
    await expect(disconnected).rejects.toThrow("connection closed")
    expect(client.events.listenerCount("health")).toBe(0)
    expect(client.events.listenerCount("end")).toBe(0)
  })

  test("onPacket filters by packet class and narrows packet data", () => {
    const client = new Client({ host: "localhost" })
    const received: number[] = []
    client.onPacket(PlayClientboundSetHealthPacket, (packet) => received.push(packet.data.health))
    client.events.emit("packet", new PlayClientboundSetExperiencePacket({ progress: 0.5, level: 2, total: 3 }))
    client.events.emit("packet", new PlayClientboundSetHealthPacket({ health: 8, food: 20, saturation: 1 }))
    expect(received).toEqual([8])
  })

  test("offPacket removes one matching registration and permits reuse", () => {
    const client = new Client({ host: "localhost" })
    const received: number[] = []
    const handler = (packet: PlayClientboundSetHealthPacket) => received.push(packet.data.health)
    client.onPacket(PlayClientboundSetHealthPacket, handler)
    client.onPacket(PlayClientboundSetHealthPacket, handler)
    client.offPacket(PlayClientboundSetHealthPacket, handler)
    client.events.emit("packet", new PlayClientboundSetHealthPacket({ health: 8, food: 20, saturation: 1 }))
    expect(received).toEqual([8])
    client.offPacket(PlayClientboundSetHealthPacket, handler)
    client.onPacket(PlayClientboundSetHealthPacket, handler)
    client.events.emit("packet", new PlayClientboundSetHealthPacket({ health: 7, food: 20, saturation: 1 }))
    expect(received).toEqual([8, 7])
  })

  test("plugin unload removes typed packet listeners", () => {
    const client = new Client({ host: "localhost" })
    const received: number[] = []
    const handler = (packet: PlayClientboundSetHealthPacket) => received.push(packet.data.health)
    const plugin = (target: Client) => {
      target.onPacket(PlayClientboundSetHealthPacket, handler)
    }
    client.use(plugin)
    expect(client.unloadPlugin(plugin)).toBe(true)
    client.events.emit("packet", new PlayClientboundSetHealthPacket({ health: 8, food: 20, saturation: 1 }))
    expect(received).toEqual([])
    client.use(plugin)
    client.events.emit("packet", new PlayClientboundSetHealthPacket({ health: 7, food: 20, saturation: 1 }))
    expect(received).toEqual([7])
  })

  test("plugin unload cancels waitFor and releases its listeners", async () => {
    const client = new Client({ host: "localhost" })
    let pending!: Promise<unknown>
    const plugin = (target: Client) => {
      pending = target.waitFor("health", { timeout: 60_000 })
    }
    client.use(plugin)
    expect(client.events.listenerCount("health")).toBe(1)
    expect(client.events.listenerCount("end")).toBe(1)

    client.unloadPlugin(plugin)
    await expect(pending).rejects.toThrow("plugin unloaded")
    expect(client.events.listenerCount("health")).toBe(0)
    expect(client.events.listenerCount("end")).toBe(0)
  })

  test("failed plugin setup cancels waitFor", async () => {
    const client = new Client({ host: "localhost" })
    let pending!: Promise<unknown>
    const plugin = (target: Client) => {
      pending = target.waitFor("health", { timeout: 60_000 })
      throw new Error("setup failed")
    }

    expect(() => client.use(plugin)).toThrow("setup failed")
    await expect(pending).rejects.toThrow("plugin unloaded")
    expect(client.events.listenerCount("health")).toBe(0)
    expect(client.events.listenerCount("end")).toBe(0)
  })
})
