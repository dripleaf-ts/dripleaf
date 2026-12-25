import { describe, expect, test } from "bun:test"
import { Bot, createBot, Entity, Villager } from "dripleaf"
import {
  PlayClientboundAddEntityPacket,
  PlayClientboundMoveEntityPosPacket,
  PlayClientboundMoveEntityRotPacket,
  PlayClientboundTeleportEntityPacket,
  PlayClientboundEntityPositionSyncPacket,
  PlayClientboundPlayerLookAtPacket,
  Writer,
  type MetadataEntry,
} from "@dripleaf/protocol"
import { EntityTypes } from "@dripleaf/registry"
import { EntityViewStore, Hand, type SpawnPayload } from "../packages/bot/src/entity-view"

const idOf = (name: string) => EntityTypes.byName[name]?.id ?? -1
const entry = (index: number, value: unknown): MetadataEntry => ({ index, type: 0, value })
const item = (id: number) => ({
  id,
  count: 1,
  patch: { added: new Map<number, unknown>(), removed: new Set<number>() },
})

class TestBot extends Bot {
  syncPositionForTest(): void {
    this.syncPosition()
  }
}

let nextUuid = 0
const spawn = (
  store: EntityViewStore,
  overrides: Partial<SpawnPayload> & { type: number },
): SpawnPayload["entityId"] => {
  const entityId = overrides.entityId ?? 1
  store.spawn({
    entityId,
    uuid: `uuid-${++nextUuid}`,
    x: 0,
    y: 64,
    z: 0,
    yaw: 0,
    pitch: 0,
    velocity: { x: 0, y: 0, z: 0 },
    ...overrides,
  })
  return entityId
}

describe("EntityView basics", () => {
  test("exports hand wire values", () => {
    expect(Hand.Offhand).toBe(1)
  })
  test("attached entities query NBT through the configured client path", async () => {
    const expected = { type: "string", value: "cow" } as const
    const store = new EntityViewStore({ queryTags: async () => expected })
    const entity = store.entities.get(spawn(store, { type: idOf("cow") }))!
    expect(await entity.queryNbt()).toBe(expected)
  })

  test("detached entities reject NBT queries clearly", () => {
    const store = new EntityViewStore()
    const entity = store.entities.get(spawn(store, { type: idOf("cow") }))!
    expect(() => entity.queryNbt()).toThrow("entity query transport is not configured")
  })

  test("supports independently configured entity actions", () => {
    const sent: number[] = []
    const store = new EntityViewStore({ interact: (id) => sent.push(id) })
    const id = spawn(store, { type: idOf("cow") })
    const entity = store.entities.get(id)!
    expect(entity.attached).toBe(true)
    expect(entity.interactionAttached).toBe(true)
    expect(entity.attackAttached).toBe(false)
    entity.interact()
    expect(sent).toEqual([id])
    expect(() => entity.attack()).toThrow("entity attack transport is not configured")
  })

  test("only a villager entity has an immediate open action", () => {
    const sent: number[] = []
    const store = new EntityViewStore({ interact: (entityId) => sent.push(entityId) })
    const villagerId = spawn(store, { type: idOf("villager") })
    const cowId = spawn(store, { entityId: 2, type: idOf("cow") })
    const villager = store.entities.get(villagerId)!
    const cow = store.entities.get(cowId)!

    expect(villager).toBeInstanceOf(Villager)
    expect("open" in cow).toBe(false)
    if (!(villager instanceof Villager)) throw new Error("villager type was not specialized")
    villager.open()
    expect(sent).toEqual([villagerId])
  })

  test("player, zombie and item entities expose their metadata", () => {
    const store = new EntityViewStore()
    const player = spawn(store, { entityId: 1, type: idOf("player") })
    const zombie = spawn(store, { entityId: 2, type: idOf("zombie") })
    const itemEntity = spawn(store, { entityId: 3, type: idOf("item") })

    store.updateMetadata({
      entityId: player,
      entries: [entry(0, 0b1000_0001), entry(2, { text: "khao" }), entry(6, 2), entry(9, 20), entry(1, 300)],
    })
    store.updateMetadata({ entityId: zombie, entries: [entry(9, 18.5), entry(16, true)] })
    store.updateMetadata({ entityId: itemEntity, entries: [entry(8, { item: "minecraft:stone", count: 2 })] })

    const playerView = store.byId(player)!
    expect(playerView.typeName).toBe("player")
    expect(playerView.isPlayer).toBe(true)
    expect(playerView.isAlive).toBe(true)
    expect(playerView.metadataFields.health).toBe(20)
    expect(playerView.airSupply).toBe(300)
    expect(playerView.pose).toBe(2)
    expect(playerView.customName).toEqual({ text: "khao" })
    expect(playerView.displayName).toBe("khao")
    expect(playerView.flags).toMatchObject({ on_fire: true, sprinting: false })

    const zombieView = store.byId(zombie)!
    expect(zombieView.typeName).toBe("zombie")
    expect(zombieView.isPlayer).toBe(false)
    expect(zombieView.health).toBe(18.5)
    expect(zombieView.metadataFields.health).toBe(18.5)
    expect(zombieView.metadataFields.get("baby")).toBe(true)

    const itemView = store.byId(itemEntity)!
    expect(itemView.typeName).toBe("item")
    expect(itemView.metadataFields.health).toBeUndefined()
    expect(itemView.isAlive).toBe(true)
    expect(itemView.metadataFields.get("item")).toEqual({ item: "minecraft:stone", count: 2 })
  })

  test("health updates before and after death", () => {
    const store = new EntityViewStore()
    const id = spawn(store, { entityId: 4, type: idOf("zombie") })
    const view = store.byId(id)!

    expect(view.metadataFields.health).toBeUndefined()
    store.updateMetadata({ entityId: id, entries: [entry(9, 20)] })
    expect(view.metadataFields.health).toBe(20)

    store.updateMetadata({ entityId: id, entries: [entry(9, 0)] })
    expect(view.metadataFields.health).toBe(0)
    expect(view.isAlive).toBe(false)
  })

  test("player info supplies the name and display name", () => {
    const store = new EntityViewStore()
    const uuid = "player-uuid"
    store.updatePlayerInfo({ players: [{ uuid, name: "khao", latency: 42 }] })
    const id = spawn(store, { entityId: 5, uuid, type: idOf("player") })

    const view = store.byId(id)!
    expect(view.name).toBe("khao")
    expect(view.displayName).toBe("khao")
    expect(view.player?.latency).toBe(42)
    expect(store.byName("khao")?.id).toBe(id)
    expect(store.byUuid(uuid)?.id).toBe(id)

    store.updatePlayerInfo({ players: [{ uuid, displayName: { text: "Khao" } }] })
    expect(view.displayName).toBe("Khao")

    store.updatePlayerInfo({ players: [{ uuid, name: "renamed" }] })
    expect(store.byName("renamed")?.id).toBe(id)
    expect(view.name).toBe("renamed")

    store.removePlayers({ players: [uuid] })
    expect(view.player).toBeUndefined()
  })

  test("metadata updates are ignored when the blob failed to decode", () => {
    const store = new EntityViewStore()
    const id = spawn(store, { entityId: 6, type: idOf("zombie") })
    store.updateMetadata({ entityId: id, entries: null })
    expect(store.byId(id)!.health).toBeUndefined()
  })
})

describe("EntityView side tables", () => {
  test("equipment, effects and attributes come from entity state", () => {
    const store = new EntityViewStore()
    const id = spawn(store, { entityId: 7, type: idOf("zombie") })
    const view = store.byId(id)!

    store.setEquipment({
      entityId: id,
      equipment: [
        { slot: 0, item: item(5) },
        { slot: 1, item: null },
      ],
    })
    expect(view.equipment.get(0)?.id).toBe(5)
    expect(view.equipment.get(1)).toBeNull()

    store.updateEffect({ entityId: id, effect: 1, amplifier: 2, duration: 100, flags: 0 })
    expect(view.effects).toHaveLength(1)
    expect(view.effects[0]?.amplifier).toBe(2)
    store.removeEffect({ entityId: id, effect: 1 })
    expect(view.effects).toEqual([])

    store.updateAttributes({ entityId: id, values: [{ attribute: 0, base: 10, modifiers: [] }] })
    expect(view.attributes?.get(0)?.base).toBe(10)
  })

  test("passengers, vehicle, leash and head yaw", () => {
    const store = new EntityViewStore()
    const vehicle = spawn(store, { entityId: 10, type: idOf("boat") })
    const rider = spawn(store, { entityId: 11, type: idOf("zombie") })
    const holder = spawn(store, { entityId: 12, type: idOf("player") })

    store.setPassengers({ vehicle, passengers: [rider] })
    expect(store.byId(vehicle)!.passengers).toEqual([rider])
    expect(store.byId(rider)!.vehicle).toBe(vehicle)
    expect(store.byId(rider)!.passengers).toEqual([])

    store.setEntityLink({ sourceId: holder, destId: rider })
    expect(store.byId(holder)!.leash).toBe(rider)
    expect(store.byId(rider)!.leash).toBe(holder)

    store.rotateHead({ entityId: rider, headYaw: 45 })
    expect(store.byId(rider)!.headYaw).toBe(45)
    expect(store.byId(vehicle)!.headYaw).toBe(0)
  })

  test("positions, movement, teleport and distance", () => {
    const store = new EntityViewStore()
    const id = spawn(store, { entityId: 20, type: idOf("zombie"), x: 0, y: 64, z: 0 })
    const view = store.byId(id)!

    store.move({ entityId: id, dx: 1, dy: 0, dz: 0, yaw: 90 })
    expect(view.position.x).toBeCloseTo(1)
    expect(view.yaw).toBe(90)

    store.teleport({ entityId: id, x: 3, y: 70, z: 4, yaw: 180, pitch: 10 })
    expect(view.position).toEqual({ x: 3, y: 70, z: 4 })

    store.velocity({ entityId: id, velocity: { x: 0.1, y: -0.2, z: 0 } })
    expect(view.velocity).toEqual({ x: 0.1, y: -0.2, z: 0 })

    expect(view.distanceTo({ x: 3, y: 70, z: 6 })).toBeCloseTo(2)
  })

  test("despawn drops the entity, its views and side state", () => {
    const store = new EntityViewStore()
    const id = spawn(store, { entityId: 30, type: idOf("zombie") })
    store.updateEffect({ entityId: id, effect: 1, amplifier: 0, duration: 20, flags: 0 })
    const view = store.byId(id)!

    store.despawn({ entityIds: [id] })
    expect(store.byId(id)).toBeUndefined()
    expect(store.all).toEqual([])
    expect(view.effects).toEqual([])
  })

  test("shares an existing entity map and state, like Bot does", () => {
    const store = new EntityViewStore()
    const shared = new EntityViewStore({ entities: store.entities, state: store.state, tracking: store.tracking })
    const id = spawn(store, { entityId: 40, type: idOf("player") })

    expect(shared.byId(id)?.id).toBe(id)
    shared.updateMetadata({ entityId: id, entries: [entry(9, 12)] })
    expect(store.byId(id)!.metadataFields.health).toBe(12)
  })
})

test("Bot applies decoded relative movement exactly once in block units", () => {
  const bot = createBot({ host: "localhost", physics: "disabled" })
  bot.state = "play"
  const spawned = new PlayClientboundAddEntityPacket({
    entityId: 1,
    uuid: "00000000-0000-0000-0000-000000000001",
    type: idOf("zombie"),
    x: 0,
    y: 64,
    z: 0,
    yaw: 90,
    pitch: -45,
    headPitch: 180,
    objectData: -1,
    velocity: { x: 0, y: 0, z: 0 },
  })
  const decodedSpawn = PlayClientboundAddEntityPacket.fromBuffer(spawned.toBuffer()).data
  expect(decodedSpawn.yaw).toBe(90)
  expect(decodedSpawn.pitch).toBe(-45)
  expect(decodedSpawn.headPitch).toBe(-180)
  expect(decodedSpawn.objectData).toBe(-1)
  const moved = new PlayClientboundMoveEntityPosPacket({
    entityId: 1,
    dx: 1,
    dy: -0.25,
    dz: 0.5,
    yaw: undefined,
    pitch: undefined,
    onGround: true,
    steps: [],
  })
  const rotated = new PlayClientboundMoveEntityRotPacket({ entityId: 1, yaw: 90, pitch: 0, onGround: true })
  const teleported = new PlayClientboundTeleportEntityPacket({
    entityId: 1,
    x: 2,
    y: 0,
    z: 0,
    dx: 0,
    dy: 0,
    dz: 0,
    yaw: 45,
    pitch: 0,
    flags: 1 | 2 | 4 | 8,
    onGround: true,
  })
  const sync = new PlayClientboundEntityPositionSyncPacket({
    entityId: 1,
    pathKind: 0,
    position: { x: 8, y: 70, z: 6 },
    steps: [],
    yaw: 45,
    pitch: 0,
    onGround: true,
  })

  for (const packet of [spawned, moved, rotated, teleported]) {
    bot.connection.receiveFrame(new Writer().writeVarInt(packet.id).writeBytes(packet.toBuffer()).finish())
  }

  const entity = bot.entities.get(1)
  expect(entity).toBeInstanceOf(Entity)
  expect(entity?.position).toEqual({ x: 3, y: 63.75, z: 0.5 })
  expect(entity?.yaw).toBe(135)
  expect(bot.entities.get(1)).toBe(entity)
  bot.connection.receiveFrame(new Writer().writeVarInt(sync.id).writeBytes(sync.toBuffer()).finish())
  expect(entity?.position).toEqual({ x: 8, y: 70, z: 6 })
  expect(entity?.yaw).toBe(45)
})

test("self entity sync and look-at packets move bot physics", () => {
  const bot = createBot({ host: "localhost", physics: "disabled" })
  bot.state = "play"
  bot.entityId = 42
  const send = (packet: { id: number; toBuffer(): Uint8Array }) =>
    bot.connection.receiveFrame(new Writer().writeVarInt(packet.id).writeBytes(packet.toBuffer()).finish())

  send(
    new PlayClientboundEntityPositionSyncPacket({
      entityId: 42,
      pathKind: 0,
      position: { x: 100, y: 64, z: 0 },
      steps: [],
      yaw: 90,
      pitch: 0,
      onGround: true,
    }),
  )
  expect(bot.physics.position).toEqual({ x: 100, y: 64, z: 0 })
  expect(bot.physics.yaw).toBe(90)
  expect(bot.position).toEqual({ x: 100, y: 64, z: 0 })

  send(
    new PlayClientboundTeleportEntityPacket({
      entityId: 42,
      x: 1,
      y: 64,
      z: 0,
      dx: 0,
      dy: 0,
      dz: 0,
      yaw: 0,
      pitch: 0,
      flags: 1,
      onGround: true,
    }),
  )
  expect(bot.physics.position.x).toBe(101)

  send(new PlayClientboundPlayerLookAtPacket({ fromAnchor: 1, position: { x: 101, y: 65.62, z: 10 }, entity: null }))
  expect(bot.physics.yaw).toBeCloseTo(0)
  expect(bot.physics.pitch).toBeCloseTo(0)
})

test("bot.player is the tracked self entity and clears at disconnect", () => {
  const bot = new TestBot({ host: "localhost", physics: "disabled" })
  bot.profile = { username: "self", uuid: "self-uuid" }
  bot.entityId = 42
  expect(bot.player).toBeUndefined()
  const worldState = {
    dimension: 0,
    name: "minecraft:overworld",
    hashedSeed: 0n,
    gamemode: "survival" as const,
    previousGamemode: null,
    isDebug: false,
    isFlat: false,
    death: null,
    portalCooldown: 0,
    seaLevel: 0,
  }
  bot.events.emit("spawn", {
    entityId: 42,
    isHardcore: false,
    worldNames: [worldState.name],
    maxPlayers: 1,
    viewDistance: 8,
    simulationDistance: 8,
    reducedDebugInfo: false,
    enableRespawnScreen: true,
    doLimitedCrafting: false,
    worldState,
    onlineMode: false,
    enforcesSecureChat: false,
    dimension: { name: worldState.name, minY: -64, height: 384 },
  })
  const player = bot.player!
  expect(player).toMatchObject({ id: 42, uuid: "self-uuid", name: "self", type: idOf("player") })
  expect(player).toBe(bot.entities.get(42)!)
  bot.events.emit("health", { health: 17, food: 13, saturation: 4 })
  bot.gameMode = "creative"
  bot.events.emit("gameState", { reason: 3, value: 1 })
  expect(player).toMatchObject({ health: 17, food: 13, saturation: 4, gameMode: "creative" })
  bot.position = { x: 2, y: 70, z: 4 }
  bot.velocity = { x: 0.1, y: 0, z: 0 }
  bot.yaw = 30
  bot.pitch = 5
  bot.events.emit("position", { teleportId: 1, x: 2, y: 70, z: 4, dx: 0.1, dy: 0, dz: 0, yaw: 30, pitch: 5, flags: 0 })
  expect(player).toMatchObject({ position: { x: 2, y: 70, z: 4 }, yaw: 30, pitch: 5, velocity: { x: 0.1, y: 0, z: 0 } })
  bot.look(90, 10)
  expect(player).toMatchObject({ yaw: 90, pitch: 10 })
  bot.connection.send = () => {}
  bot.physics.position = { x: 3, y: 71, z: 5 }
  bot.physics.velocity = { x: 0.2, y: 0.1, z: 0 }
  bot.physics.yaw = 95
  bot.syncPositionForTest()
  expect(player).toMatchObject({ position: { x: 3, y: 71, z: 5 }, yaw: 95, velocity: { x: 0.2, y: 0.1, z: 0 } })
  bot.events.emit("spawnEntity", {
    entityId: 42,
    uuid: "self-uuid",
    type: idOf("player"),
    x: 2,
    y: 70,
    z: 4,
    yaw: 90,
    pitch: 10,
    headPitch: 0,
    velocity: { x: 0, y: 0, z: 0 },
  })
  expect(bot.player).toBe(player)
  expect(player.name).toBe("self")
  bot.gameMode = "adventure"
  bot.events.emit("respawn", { worldState: { ...worldState, gamemode: "adventure" }, copyMetadata: 0 })
  expect(bot.player).toBe(player)
  expect(bot.entities.size).toBe(1)
  expect(player.gameMode).toBe("adventure")
  bot.events.emit("end", {})
  expect(bot.player).toBeUndefined()
  expect(bot.entities.size).toBe(0)
})
