import { type Bot, type ClientEvents } from "dripleaf"

// test-local replacement for the removed Bot.waitFor helper
export function waitForEvent<K extends keyof ClientEvents>(
  bot: Bot,
  event: K,
  timeoutMs?: number,
): Promise<ClientEvents[K]> {
  return new Promise((resolve, reject) => {
    const timer =
      timeoutMs === undefined
        ? undefined
        : setTimeout(() => {
            bot.off(event, handler)
            reject(new Error(`timed out waiting for ${String(event)}`))
          }, timeoutMs)
    const handler = (value: ClientEvents[K]) => {
      if (timer) clearTimeout(timer)
      resolve(value)
    }
    bot.once(event, handler)
  })
}
