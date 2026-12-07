import { definePlugin, type Bot } from "dripleaf"

export interface ChatPluginOptions {
  prefix?: string
}

export function chatPlugin(options: ChatPluginOptions = {}) {
  return definePlugin<Bot>({ id: "chat-commands", name: "Chat Commands", version: "0.1.0" }, (bot) => {
    const prefix = options.prefix ?? "!"
    return bot.listen("message", (message) => {
      if (message.text.startsWith(`${prefix}ping`)) bot.chat("pong")
      if (message.text === `${prefix}pos`) {
        const p = bot.physics.position
        bot.chat(`x=${p.x.toFixed(1)} y=${p.y.toFixed(1)} z=${p.z.toFixed(1)}`)
      }
    })
  })
}
