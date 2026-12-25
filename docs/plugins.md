# Plugins

A plugin is a function that gets the bot and can return a cleanup function. No base class, no manifest file.

```ts
import { defineBotPlugin } from "dripleaf"

export const ping = defineBotPlugin({ id: "ping", name: "Ping", version: "1.0.0" }, (bot) =>
  bot.listen("message", ({ text }) => {
    if (text === "!ping") bot.chat("pong")
  }),
)
```

`defineBotPlugin` infers the full `Bot` API in setup. Use `definePlugin` for plugins that can also run on a plain `Client`.

Pass as many as you like to `createBot`. They run once the bot has a world, inventory and physics, so setup can safely use them:

```ts
const bot = createBot({ host, auth, plugins: [ping, metrics] })
```

You can also call `bot.use(plugin)` or `bot.use([a, b])` later, inspect `bot.plugins`, and remove one with `bot.unloadPlugin(id)`.

## Events

`on` and `once` are chainable. `listen` returns an unsubscribe function, which is usually what a plugin wants:

```ts
const stop = bot.listen("health", ({ health }) => {
  if (health < 5) bot.chat("low")
})
```

The main events: `spawn`, `position`, `health`, `chunk`, `blockChange`, `message`, `chat`, `playerInfo`, `spawnEntity`, `entityMove`, `entityDestroy`, `packet`, `packetError`, `kick`, `end`, `error`, `resourcePack`. `pluginError` fires when one of your listeners throws.

`bot.world` provides the current loaded world, and `bot.world.blockAt(x, y, z)` (or `bot.world.blockAt(position)`) returns `null` for an unloaded chunk. Block objects describe the state at lookup time; look up the position again when you need current state.

When you need the actual packet, skip `packet` and use the class:

```ts
import { PlayClientboundKeepAlivePacket } from "dripleaf/protocol"

bot.on("packet", (packet) => {
  if (packet instanceof PlayClientboundKeepAlivePacket) console.log(packet.data.id)
})

const stop = bot.listen("packet", (packet) => {
  if (packet instanceof PlayClientboundKeepAlivePacket) console.log(packet.data.id)
})
```

`listen` returns an unsubscribe like `on` does. The `packet` event carries decoded packet instances for known packets, so `instanceof` gives you the typed payload.

## Sending

```ts
import { PlayServerboundChatCommandPacket } from "dripleaf"

bot.connection.send(new PlayServerboundChatCommandPacket({ command: "help" }))
```

`bot.connection.send` takes packet instances. `bot.connection.sendRaw(id, bytes)` is available for raw payloads.

## Caller-controlled digging

This plugin reports server block updates at a position. The application chooses when to start, finish, abort, or stop observing. The update may reflect any server-side change, so the application decides what it means.

```ts
import { createBot, defineBotPlugin, type Vec3 } from "dripleaf"

function observeBlock(position: Vec3, onUpdate: (stateId: number) => void) {
  return defineBotPlugin("observe-block", (bot) =>
    bot.listen("blockChange", (update) => {
      const p = update.position
      if (p.x === position.x && p.y === position.y && p.z === position.z) {
        onUpdate(update.stateId)
      }
    }),
  )
}

const bot = createBot({ host: "localhost", username: "Explorer" })
await bot.connect()

const position = { x: 0, y: 64, z: 0 }
const block = bot.world.blockAt(position)
if (block) {
  bot.use(observeBlock(position, (stateId) => console.log("server block state:", stateId)))
  block.startDigging()

  const finish = () => block.finishDigging()
  const cancel = () => block.abortDigging()
  const stopObserving = () => bot.unloadPlugin("observe-block")
}
```

For section updates, also listen to `multiBlockChange`. Neither event implies that a particular digging action succeeded.

## Lifecycle

Setup runs after construction. Duplicate ids are rejected, and so is a plugin whose setup throws — anything loaded earlier in the same array is unloaded again. A throwing listener emits `pluginError` and doesn't kill the others. Loaded plugins are unloaded on `end`, so their return cleanup runs; keep any stop functions you created outside a plugin yourself.

Use `combineCleanups` to release several subscriptions or other resources. It runs them in reverse order, attempts every cleanup even if one throws, and runs each group only once:

```ts
import { combineCleanups, defineBotPlugin } from "dripleaf"

const monitor = defineBotPlugin("monitor", (bot) => {
  const stopHealth = bot.listen("health", ({ health }) => console.log(health))
  const stopChunks = bot.listen("chunk", ({ x, z }) => console.log(x, z))
  return combineCleanups(stopHealth, stopChunks)
})
```

## Testing

Plugins are just functions, so tests can build a bot with `new OfflineAuth("Test")`, load the plugin and drive it through public methods and events. For a real login/config/play run, `scripts/integration.sh` starts a vanilla server and runs the integration test.
