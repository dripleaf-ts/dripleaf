import {
  PlayServerboundAcceptTeleportationPacket,
  PlayServerboundPlayerLoadedPacket,
  PositionUpdate,
} from "@dripleaf/protocol"
import type { DispatchHandlers } from "./types"

export const worldHandlers = {
  login: (client, login) => {
    client.entityId = login.entityId
    client.viewDistance = login.viewDistance
    client.gameMode = login.worldState.gamemode
    client.worldName = login.worldState.name
    client.dimension = client.resolveDimension(login.worldState)
    client.position = { x: 0, y: 0, z: 0 }
    client.velocity = { x: 0, y: 0, z: 0 }
    client.connection.send(new PlayServerboundPlayerLoadedPacket(undefined))
    client.sendChatSessionUpdate()
    client.spawned = true
    if (client.connectTimer) clearTimeout(client.connectTimer)
    client.connectTimer = undefined
    // resolve before emitting spawn: a listener that quits must not turn
    // this successful connect() into a rejection via fail()
    const resolve = client.connectResolve
    client.connectResolve = undefined
    client.connectReject = undefined
    client.connectPromise = undefined
    resolve?.(client.profile!)
    client.events.emit("spawn", { ...login, dimension: client.dimension })
  },
  player_position: (client, position) => {
    const flags = position.flags
    const x = position.x + (flags & 1 ? client.position.x : 0)
    const y = position.y + (flags & 2 ? client.position.y : 0)
    const z = position.z + (flags & 4 ? client.position.z : 0)
    const yaw = position.yaw + (flags & 8 ? client.yaw : 0)
    const pitch = Math.max(-90, Math.min(90, position.pitch + (flags & 16 ? client.pitch : 0)))
    let velocity = client.velocity
    if (flags & 256) {
      const pitchChange = ((client.pitch - pitch) * Math.PI) / 180
      const yawChange = ((client.yaw - yaw) * Math.PI) / 180
      const pitchCos = Math.cos(pitchChange)
      const pitchSin = Math.sin(pitchChange)
      const yawCos = Math.cos(yawChange)
      const yawSin = Math.sin(yawChange)
      const rotatedY = velocity.y * pitchCos + velocity.z * pitchSin
      const rotatedZ = velocity.z * pitchCos - velocity.y * pitchSin
      velocity = { x: velocity.x * yawCos + rotatedZ * yawSin, y: rotatedY, z: rotatedZ * yawCos - velocity.x * yawSin }
    }
    const dx = position.dx + (flags & 32 ? velocity.x : 0)
    const dy = position.dy + (flags & 64 ? velocity.y : 0)
    const dz = position.dz + (flags & 128 ? velocity.z : 0)
    client.position = { x, y, z }
    client.velocity = { x: dx, y: dy, z: dz }
    client.yaw = yaw
    client.pitch = pitch
    client.connection.send(
      new PlayServerboundAcceptTeleportationPacket({
        teleportId: position.teleportId,
        x,
        y,
        z,
        yaw,
        pitch,
      }),
    )
    client.events.emit("position", new PositionUpdate(position.teleportId, x, y, z, dx, dy, dz, yaw, pitch, flags))
  },
  level_chunk_with_light: (client, data) => {
    client.events.emit("chunk", data)
  },
  light_update: (client, data) => {
    client.events.emit("updateLight", data)
  },
  forget_level_chunk: (client, data) => {
    client.events.emit("unloadChunk", data)
  },
  block_update: (client, data) => {
    client.events.emit("blockChange", data)
  },
  block_changed_ack: (client, data) => {
    client.events.emit("blockChangedAck", data)
  },
  block_event: (client, data) => {
    client.events.emit("blockEvent", data)
  },
  level_event: (client, data) => {
    client.events.emit("levelEvent", data)
  },
  section_blocks_update: (client, data) => {
    client.events.emit("multiBlockChange", data)
  },
  set_time: (client, data) => {
    client.events.emit("time", data)
  },
  set_default_spawn_position: (client, data) => {
    client.spawnPosition = data
    client.events.emit("spawnPosition", data)
  },
  chunks_biomes: (client, data) => {
    client.events.emit("chunksBiomes", data)
  },
  ticking_state: (client, data) => {
    client.events.emit("tickingState", data)
  },
  ticking_step: (client, data) => {
    client.events.emit("tickingStep", data)
  },
  set_simulation_distance: (client, data) => {
    client.events.emit("simulationDistance", { distance: data.distance })
  },
  set_chunk_cache_center: (client, data) => {
    client.events.emit("chunkCacheCenter", data)
  },
  set_chunk_cache_radius: (client, data) => {
    client.events.emit("chunkCacheRadius", data)
  },
  block_entity_data: (client, data) => {
    client.events.emit("blockEntityData", data)
  },
} satisfies DispatchHandlers
