import {
  ConfigurationServerboundFinishConfigurationPacket,
  ConfigurationServerboundKeepAlivePacket,
  ConfigurationServerboundPongPacket,
  ConfigurationServerboundSelectKnownPacksPacket,
  PlayServerboundChunkBatchReceivedPacket,
  PlayServerboundConfigurationAcknowledgedPacket,
  PlayServerboundKeepAlivePacket,
  PlayServerboundPongPacket,
} from "@dripleaf/protocol"
import type { DispatchHandlers } from "./types"

export const configurationHandlers = {
  registry_data: (client, registry) => {
    client.registryData.apply(registry)
    if (registry.id === "minecraft:dialog") {
      // keep null holes: registry dialog ids are positional (id + 1)
      client.flows.setDialogRegistry(registry.entries.map((entry) => entry.value))
    }
    client.events.emit("registry", registry)
  },
  update_tags: (client, tags) => {
    client.registryData.applyTags(tags)
    client.events.emit("tags", tags)
  },
  select_known_packs: (client) => {
    if (client.state === "configuration") {
      client.connection.send(new ConfigurationServerboundSelectKnownPacksPacket({ packs: [] }))
    }
  },
  finish_configuration: (client) => {
    if (client.state === "configuration") {
      client.connection.send(new ConfigurationServerboundFinishConfigurationPacket(undefined))
      client.setState("play")
      client.events.emit("configurationEnd", undefined)
    }
  },
  keep_alive: (client, keepAlive) => {
    if (client.state === "configuration") client.connection.send(new ConfigurationServerboundKeepAlivePacket(keepAlive))
    else if (client.state === "play") client.connection.send(new PlayServerboundKeepAlivePacket(keepAlive))
    client.events.emit("keepAlive", keepAlive)
  },
  ping: (client, ping) => {
    if (client.state === "configuration") client.connection.send(new ConfigurationServerboundPongPacket(ping))
    else if (client.state === "play") client.connection.send(new PlayServerboundPongPacket(ping))
  },
  chunk_batch_finished: (client) => {
    client.connection.send(new PlayServerboundChunkBatchReceivedPacket({ chunksPerTick: 16 }))
  },
  reset_chat: (client) => {
    client.lastSeen.reset()
    client.social.resetPendingAcknowledgements()
  },
  start_configuration: (client) => {
    client.setState("configuration")
    client.connection.send(new PlayServerboundConfigurationAcknowledgedPacket(undefined))
    client.events.emit("configurationStart", undefined)
  },
} satisfies DispatchHandlers
