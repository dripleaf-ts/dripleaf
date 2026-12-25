# Plugins

A plugin is a function that takes the bot. Use `bot.on` for events, just as you would in the rest of your bot code.

```ts
import { createBot, type Bot } from "dripleaf"

function ping(bot: Bot) {
  bot.on("message", ({ text }) => {
    if (text === "!ping") bot.chat("pong")
  })
}

const bot = createBot({ host: "localhost", username: "Explorer" })
bot.use(ping)
await bot.connect()
```

For options, use a function that returns your plugin. Type the options like any other TypeScript parameter:

```ts
function greet({ message }: { message: string }) {
  return (bot: Bot) => {
    bot.on("spawn", () => bot.chat(message))
  }
}

bot.use(greet({ message: "Hello!" }))
```

You can pass plugins in `createBot({ plugins: [ping] })`, load them later with `bot.use`, or call `ping(bot)` directly. `bot.use` and the constructor track listeners added synchronously during setup and remove them on disconnect or `bot.unloadPlugin(ping)`. Return a cleanup function if the plugin also starts a timer or owns another resource. If you call the function directly, manage its listeners yourself with `bot.off`.

Use named events for normal bot behavior. For a specific wire packet, use `bot.on("packet", ...)` and narrow with `instanceof` against the packet class. To send a packet, pass an instance to `bot.connection.send(packet)`.

For digging, look up the block with `bot.world.blockAt(position)`, then call `startDigging()`, `finishDigging()`, or `abortDigging()` when your application decides. The `blockChange` and `multiBlockChange` events report server updates; neither event confirms that a particular digging action succeeded.
