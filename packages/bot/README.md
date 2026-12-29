# dripleaf

A Minecraft bot library. Typed, event driven, and small enough to read: world, entities, inventory, physics, actions and plugins on top of a hand-written 26.3 protocol.

Requires Bun 1.4.5 or newer. Follow the [Git installation instructions](https://github.com/dripleaf-ts/dripleaf#install-from-git-in-your-own-project) to install into your project. The example below expects a Minecraft Java 26.3 server that allows offline players.

```ts
import { createBot } from "dripleaf"

const bot = createBot({ host: "localhost", username: "Bot" })
bot.on("spawn", () => bot.chat("hi"))
bot.on("message", (message) => console.log(message.text))
await bot.connect()
```

See the [project README](https://github.com/dripleaf-ts/dripleaf#readme) for Microsoft sign-in and more bot examples, or the [bot API guide](https://github.com/dripleaf-ts/dripleaf/blob/main/docs/api.md) for details.
