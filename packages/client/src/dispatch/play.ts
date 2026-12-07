import type { DispatchHandlers } from "./types"

export const playHandlers = {
  set_health: (client, data) => {
    client.health = data.health
    client.food = data.food
    client.saturation = data.saturation
    client.events.emit("health", data)
  },
  player_combat_kill: (client, data) => {
    client.events.emit("death", { message: data.message, playerId: data.playerId })
  },
  player_abilities: (client, data) => {
    client.abilities = data
    client.events.emit("abilities", client.abilities)
  },
  game_event: (client, gameState) => {
    if (gameState.reason === 3)
      client.gameMode = ["survival", "creative", "adventure", "spectator"][gameState.value] ?? client.gameMode
    else if (gameState.reason === 5) client.immediateRespawn = gameState.value !== 0
    client.events.emit("gameState", gameState)
  },
  player_info_update: (client, info) => {
    for (const player of info.players) {
      const existing = client.players.get(player.uuid) ?? { uuid: player.uuid }
      // only overwrite fields this update actually carries, so a gamemode
      // update can't clobber the stored chat session (and vice versa)
      const merged = { ...existing }
      for (const [key, value] of Object.entries(player)) {
        if (value !== undefined) (merged as Record<string, unknown>)[key] = value
      }
      client.players.set(player.uuid, merged)
    }
    client.social.applyPlayerInfo(info.action, info.players)
    client.events.emit("playerInfo", info)
    if (info.action & 4 && client.profile) {
      const ownUuid = client.profile.uuid.replaceAll("-", "").toLowerCase()
      const own = info.players.find((player) => player.uuid.replaceAll("-", "").toLowerCase() === ownUuid)
      if (own?.gamemode !== undefined)
        client.gameMode = ["survival", "creative", "adventure", "spectator"][own.gamemode] ?? client.gameMode
    }
    if (info.action & 2 && client.profile && client.chatSession) {
      const ownUuid = client.profile.uuid.replaceAll("-", "").toLowerCase()
      const own = info.players.find((player) => player.uuid.replaceAll("-", "").toLowerCase() === ownUuid)
      if (own) {
        const ready = own.chatSession?.sessionId.toLowerCase() === client.chatSession.sessionId.toLowerCase()
        if (ready && !client.chatSessionReady) {
          client.chatSessionReady = true
          client.events.emit("chatSessionReady", { sessionId: client.chatSession.sessionId })
        } else if (!ready) client.chatSessionReady = false
      }
    }
  },
  player_info_remove: (client, remove) => {
    for (const uuid of remove.players) client.players.delete(uuid)
    client.social.applyPlayerRemove(remove.players)
    client.events.emit("playerRemove", remove)
  },
  respawn: (client, respawn) => {
    client.dimension = client.resolveDimension(respawn.worldState)
    client.worldName = respawn.worldState.name
    client.gameMode = respawn.worldState.gamemode
    client.events.emit("respawn", respawn)
  },
  server_data: (client, data) => {
    client.events.emit("serverData", data)
  },
  recipe_book_add: (client, data) => {
    client.events.emit("recipeBookAdd", data)
  },
  recipe_book_remove: (client, data) => {
    client.events.emit("recipeBookRemove", data)
  },
  recipe_book_settings: (client, data) => {
    client.events.emit("recipeBookSettings", data)
  },
  award_stats: (client, data) => {
    client.events.emit("stats", data)
  },
  map_item_data: (client, data) => {
    client.events.emit("mapItemData", data)
  },
  update_advancements: (client, data) => {
    client.events.emit("advancements", data)
  },
  select_advancements_tab: (client, data) => {
    client.events.emit("advancementTab", data)
  },
  commands: (client, data) => {
    client.commands = data
    client.events.emit("commands", client.commands)
  },
  set_objective: (client, data) => {
    client.events.emit("scoreboardObjective", data)
  },
  set_score: (client, data) => {
    client.events.emit("scoreboardScore", data)
  },
  set_display_objective: (client, data) => {
    client.events.emit("scoreboardDisplay", data)
  },
  reset_score: (client, data) => {
    client.events.emit("scoreboardReset", data)
  },
  set_player_team: (client, data) => {
    client.events.emit("team", data)
  },
  set_experience: (client, data) => {
    client.events.emit("experience", data)
  },
  merchant_offers: (client, data) => {
    client.events.emit("merchantOffers", data)
  },
  player_rotation: (client, data) => {
    client.events.emit("playerRotation", data)
  },
  waypoint: (client, data) => {
    const key = `${data.identifierKind}:${data.identifier}`
    if (data.operation === 2) client.waypoints.delete(key)
    else client.waypoints.set(key, data)
    client.events.emit("waypoint", data)
  },
  game_rule_values: (client, data) => {
    for (const entry of data.values) client.gameRules.set(entry.key, entry.value)
    client.events.emit("gameRuleValues", data)
  },
  change_difficulty: (client, data) => {
    client.difficulty = data.difficulty
    client.difficultyLocked = data.locked
    client.events.emit("changeDifficulty", data)
  },
  low_disk_space_warning: (client, data) => {
    client.events.emit("lowDiskSpaceWarning", data)
  },
  update_recipes: (client, data) => {
    client.events.emit("updateRecipes", data)
  },
  cooldown: (client, data) => {
    client.events.emit("cooldown", data)
  },
  block_destruction: (client, data) => {
    client.events.emit("blockDestruction", data)
  },
  projectile_power: (client, data) => {
    client.events.emit("projectilePower", data)
  },
  custom_payload: (client, data) => {
    client.events.emit("customPayload", data)
  },
  open_sign_editor: (client, data) => {
    client.events.emit("openSignEditor", data)
  },
  pong_response: (client, data) => {
    client.events.emit("pongResponse", data)
  },
  tag_query: (client, data) => {
    client.resolveTagQuery(data.transactionId, data.nbt)
    client.events.emit("tagQuery", data)
  },
} satisfies DispatchHandlers
