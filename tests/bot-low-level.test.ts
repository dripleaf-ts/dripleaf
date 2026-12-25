import { describe, expect, test } from "bun:test"
import { createBot, OfflineAuth, Villager } from "dripleaf"
import { Blocks, EntityTypes, PlayServerboundChatCommandPacket } from "@dripleaf/protocol"
import type { Chunk } from "../packages/bot/src/chunk"

describe("low level bot actions", () => {
  test("explicit block sequence advances the shared allocator", () => {
    const bot = createBot({ host: "localhost", auth: new OfflineAuth("LowLevel"), physics: "disabled" })
    const sent: { sequence: number }[] = []
    bot.connection.send = (packet) => sent.push(packet.data as { sequence: number })
    bot.world.chunks.set("0,0", { getBlockState: () => Blocks.byName["stone"]!.min } as unknown as Chunk)
    const block = bot.world.blockAt(0, 64, 0)!

    block.use({ sequence: 13 })
    block.startDigging()
    bot.useItem()

    expect(sent.map(({ sequence }) => sequence)).toEqual([13, 14, 15])
  })

  test("raw connection sends packets", () => {
    const bot = createBot({ host: "localhost", auth: new OfflineAuth("LowLevel"), physics: "disabled" })
    const sent: { name: string; data: unknown }[] = []
    bot.connection.send = (packet) => sent.push({ name: packet.name, data: packet.data })

    bot.connection.send(new PlayServerboundChatCommandPacket({ command: "say hello" }))
    expect(sent.map(({ name }) => name)).toEqual(["chat_command"])
  })

  test("villager open sends an interact packet immediately", () => {
    const bot = createBot({ host: "localhost", auth: new OfflineAuth("LowLevel"), physics: "disabled" })
    const sent: { name: string; data: unknown }[] = []
    bot.connection.send = (packet) => sent.push({ name: packet.name, data: packet.data })
    bot.events.emit("spawnEntity", {
      entityId: 7,
      uuid: "villager-uuid",
      type: EntityTypes.byName["villager"]!.id,
      x: 1,
      y: 2,
      z: 3,
      yaw: 0,
      pitch: 0,
      headPitch: 0,
      velocity: { x: 0, y: 0, z: 0 },
    })
    const entity = bot.entities.get(7)

    if (!(entity instanceof Villager)) throw new Error("spawned villager has the wrong type")
    entity.open()

    expect(sent).toEqual([
      {
        name: "interact",
        data: { entityId: 7, hand: 0, location: { x: 0, y: 0, z: 0 }, sneaking: false },
      },
    ])
    entity.attack()
    entity.interact(1)
    expect(sent[1]).toEqual({ name: "attack", data: { entityId: 7 } })
    expect(sent[2]?.data).toEqual({ entityId: 7, hand: 1, location: { x: 0, y: 0, z: 0 }, sneaking: false })
  })

  test("villagers do not inherit each other's trades when a window id is reused", () => {
    const bot = createBot({ host: "localhost", physics: "disabled" })
    bot.connection.send = () => {}
    const villagers = [7, 8].map((entityId) => {
      bot.events.emit("spawnEntity", {
        entityId,
        uuid: `villager-${entityId}`,
        type: EntityTypes.byName.villager!.id,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        pitch: 0,
        headPitch: 0,
        velocity: { x: 0, y: 0, z: 0 },
      })
      const villager = bot.entities.get(entityId)
      if (!(villager instanceof Villager)) throw new Error("expected a villager")
      return villager
    })
    const [first, second] = villagers
    const open = { containerId: 1, menuType: 19, title: "Merchant" }
    const offers = {
      containerId: 1,
      offers: [],
      villagerLevel: 2,
      villagerXp: 10,
      showProgress: true,
      canRestock: true,
    }
    first.open()
    bot.events.emit("openScreen", open)
    bot.events.emit("merchantOffers", offers)
    expect(first.tradeMetadata).toMatchObject({ villagerLevel: 2, villagerXp: 10, canRestock: true })
    expect(second.tradeMetadata).toBeUndefined()

    second.open()
    bot.events.emit("openScreen", open)
    expect(second.tradeMetadata).toBeUndefined()
    bot.events.emit("merchantOffers", { ...offers, villagerLevel: 4, villagerXp: 30, canRestock: false })
    expect(second.tradeMetadata).toMatchObject({ villagerLevel: 4, villagerXp: 30, canRestock: false })
    expect(first.tradeMetadata).toBeUndefined()
    expect(first.containerId).toBeUndefined()

    bot.openContainer = open
    bot.window?.close()
    expect(second.tradeMetadata).toBeUndefined()
  })

  test("manual physics does not start ticking automatically", () => {
    const bot = createBot({ host: "localhost", auth: new OfflineAuth("LowLevel"), physics: "manual" })
    expect(bot.physicsMode).toBe("manual")
    expect(bot.startPhysics()).toBeUndefined()
    bot.stopPhysics()
  })

  test("physics defaults to automatic", () => {
    const bot = createBot({ host: "localhost", auth: new OfflineAuth("LowLevel") })
    expect(bot.physicsMode).toBe("automatic")
  })

  test("disabled physics starts protocol ticks without advancing local state", async () => {
    const bot = createBot({ host: "localhost", auth: new OfflineAuth("LowLevel"), physics: "disabled" })
    bot.spawned = true
    bot.socket = { destroyed: false } as NonNullable<typeof bot.socket>
    bot.world.isLoadedAt = () => true
    const tick = new Promise<void>((resolve) => {
      bot.connection.send = (packet) => {
        if (packet.name === "client_tick_end") resolve()
      }
    })
    bot.events.emit("position", {
      x: 0,
      y: 64,
      z: 0,
      yaw: 0,
      pitch: 0,
      dx: 0,
      dy: 0,
      dz: 0,
      flags: 0,
      teleportId: 0,
    })
    bot.events.emit("configurationEnd", undefined)
    try {
      await tick
      expect(bot.physics.position).toEqual({ x: 0, y: 64, z: 0 })
    } finally {
      bot.stopPhysics()
    }
  })

  test("wandering traders expose open with precise interaction options", () => {
    const bot = createBot({ host: "localhost", auth: new OfflineAuth("LowLevel"), physics: "disabled" })
    const sent: { name: string; data: unknown }[] = []
    bot.connection.send = (packet) => sent.push({ name: packet.name, data: packet.data })
    bot.events.emit("spawnEntity", {
      entityId: 8,
      uuid: "trader",
      type: EntityTypes.byName["wandering_trader"]!.id,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      pitch: 0,
      headPitch: 0,
      velocity: { x: 0, y: 0, z: 0 },
    })
    const trader = bot.entities.get(8)
    if (!(trader instanceof Villager)) throw new Error("trader was not specialized")
    trader.open({ hand: 1, offset: { x: 0.25, y: 0.75, z: 0.1 }, sneaking: true })
    expect(sent[0]).toEqual({
      name: "interact",
      data: { entityId: 8, hand: 1, location: { x: 0.25, y: 0.75, z: 0.1 }, sneaking: true },
    })
  })

  test("death does not schedule an automatic respawn", () => {
    const bot = createBot({ host: "localhost", auth: new OfflineAuth("LowLevel"), physics: "disabled" })
    const sent: string[] = []
    bot.connection.send = (packet) => sent.push(packet.name)
    bot.events.emit("health", { health: 0, food: 0, saturation: 0 })
    expect(bot.dead).toBe(true)
    expect(sent).toEqual([])
  })
})
