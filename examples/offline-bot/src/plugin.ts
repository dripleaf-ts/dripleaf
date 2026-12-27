import type { Bot } from "dripleaf"

export interface ChatPluginOptions {
  prefix?: string
}

export function chatPlugin(options: ChatPluginOptions = {}) {
  return (bot: Bot) => {
    const prefix = options.prefix ?? "!"
    bot.on("message", (message) => {
      if (message.text.startsWith(`${prefix}ping`)) bot.chat("pong")
      if (message.text === `${prefix}pos`) {
        const p = bot.player?.position
        if (!p) return
        bot.chat(`x=${p.x.toFixed(1)} y=${p.y.toFixed(1)} z=${p.z.toFixed(1)}`)
      }
    })
  }
}
