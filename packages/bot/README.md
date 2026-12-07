# dripleaf

A Minecraft bot library. Typed, event driven, and small enough to read: world, entities, inventory, physics, actions and plugins on top of a hand-written 26.3 protocol.

```ts
import { createBot } from "dripleaf"

const bot = createBot({ host: "localhost", username: "Bot" })
bot.on("spawn", () => bot.chat("hi"))
bot.on("message", (message) => console.log(message.text))
await bot.connect()
```

No protocol library underneath, no generated schema at runtime. Packets are classes, events are typed, and plugins are just functions. The repository README has the full API; `docs/` has the architecture and plugin notes.
