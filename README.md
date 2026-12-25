# Dripleaf

A typed, plugin-first Minecraft bot for Java Edition 26.3.

```ts
import { createBot, OfflineAuth, type Bot } from "dripleaf"

const hello = (bot: Bot) => {
  const onSpawn = () => bot.chat("hello from dripleaf")
  bot.on("spawn", onSpawn)
  return () => bot.off("spawn", onSpawn)
}

const bot = createBot({ host: "localhost", auth: new OfflineAuth("DripleafBot") })
bot.use(hello)
await bot.connect()
```

The plugin above is an ordinary typed function; plugins can return cleanup functions. See [plugin mechanics](docs/plugins.md) and the full [Bot API reference](docs/api.md).

## API guides

- [Bot API](docs/api.md) — connection, events, world, entities, inventory, and registries
- [Plugins](docs/plugins.md) — lifecycle and plain-function plugins
- [Architecture](docs/architecture.md) — package boundaries and protocol flow
- [Protocol packets](packages/protocol/README.md) and [client API](packages/client/README.md) — lower-level interfaces

The bot package root is for everyday bot, auth, registry, and domain APIs. Raw packet classes are available from `dripleaf/packets`; codecs and protocol details are available from `dripleaf/codec` and `dripleaf/protocol`. The standalone `@dripleaf/client` and `@dripleaf/protocol` package entrypoints remain available.

Pathfinding and resource-pack downloads are not built into core; use a plugin or handle downloads in your application.
