import type { DispatchHandlers } from "./types"

export const uiHandlers = {
  boss_event: (client, bar) => {
    if (bar.operation === 1) client.bossBars.delete(bar.id)
    else {
      const current = client.bossBars.get(bar.id)
      // updates for unknown bars are dropped instead of creating phantoms
      if (bar.operation !== 0 && !current) {
        client.events.emit("bossBar", bar)
        return
      }
      client.bossBars.set(bar.id, { ...current, ...bar })
    }
    client.events.emit("bossBar", bar)
  },
  clear_titles: (client, data) => {
    client.title = undefined
    client.subtitle = undefined
    if (data.resetTimes) client.titlesAnimation = { fadeIn: 10, stay: 70, fadeOut: 20 }
    client.events.emit("clearTitles", data)
  },
  tab_list: (client, data) => {
    client.tabList = data
    client.events.emit("tabList", client.tabList)
  },
  set_title_text: (client, data) => {
    client.title = data.text
    client.events.emit("title", data)
  },
  set_subtitle_text: (client, data) => {
    client.subtitle = data.text
    client.events.emit("subtitle", data)
  },
  set_titles_animation: (client, data) => {
    client.titlesAnimation = data
    client.events.emit("titlesAnimation", client.titlesAnimation)
  },
  initialize_border: (client, border) => {
    client.worldBorder = {
      centerX: border.centerX,
      centerZ: border.centerZ,
      size: border.newSize,
      warningBlocks: border.warningBlocks,
      warningDelay: border.warningTime,
    }
    client.events.emit("worldBorder", client.worldBorder)
  },
  set_border_center: (client, center) => {
    client.worldBorder = { ...client.worldBorder, centerX: center.x, centerZ: center.z }
    client.events.emit("worldBorder", client.worldBorder)
  },
  set_border_size: (client, data) => {
    client.worldBorder = { ...client.worldBorder, size: data.size }
    client.events.emit("worldBorder", client.worldBorder)
  },
  set_border_lerp_size: (client, data) => {
    client.worldBorder = {
      ...client.worldBorder,
      size: data.newSize,
      lerpFromSize: data.oldSize,
      lerpDurationTicks: Number(data.lerpTime),
    }
    client.events.emit("worldBorder", client.worldBorder)
  },
  set_border_warning_delay: (client, data) => {
    client.worldBorder = { ...client.worldBorder, warningDelay: data.warningDelay }
    client.events.emit("worldBorder", client.worldBorder)
  },
  set_border_warning_distance: (client, data) => {
    client.worldBorder = { ...client.worldBorder, warningBlocks: data.warningBlocks }
    client.events.emit("worldBorder", client.worldBorder)
  },
  open_screen: (client, data) => {
    client.openContainer = data
    client.events.emit("openScreen", client.openContainer)
  },
  container_close: (client, close) => {
    if (client.openContainer?.containerId === close.containerId) client.openContainer = undefined
    client.events.emit("containerClose", close)
  },
  container_set_content: (client, data) => {
    client.events.emit("inventory", data)
  },
  container_set_slot: (client, data) => {
    client.events.emit("slot", data)
  },
  container_set_data: (client, data) => {
    client.events.emit("containerData", data)
  },
  set_held_slot: (client, data) => {
    client.events.emit("heldSlot", data)
  },
  set_player_inventory: (client, data) => {
    client.events.emit("playerInventory", data)
  },
  set_cursor_item: (client, data) => {
    client.events.emit("cursorItem", data)
  },
} satisfies DispatchHandlers
