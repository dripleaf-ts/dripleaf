# Dripleaf

A TypeScript Minecraft bot + protocol library. Inspired by [azalea](https://github.com/azalea-rs/azalea), but shaped like a small, typed, plugin-first bot framework.

Supports only 26.3.

This repo is fully AI-slop, this was a personal project however life got the better of me and I still wanted to see a finished project so I had a swarm of agents take over the project and this is what came out of it. I decided to release this after I made a test bot and it wasn't actually that bad however if you asked me what file does what, I wouldn't have an answer for you.

This is also fully experimental and when I have some freetime, a lot of the APIs will change with no back-parity so I don't recommend using it as of now and more just develop it until it looks good before trying to use it.

To set your expectations, I want to make it fully clear that I have no care in the world for this project until it looks good so there is no saying that this project will get updates or someone will merge your PRs at all however they are welcome and I will try my best to get to them but life is life.

## Quick start

This small bot connects to a local server in offline mode and prints chat. Run it only on a server that allows offline players:

```ts
import { createBot } from "dripleaf"

const bot = createBot({ host: "localhost", username: "ExampleBot" })
bot.on("message", ({ text }) => console.log(text))
bot.on("spawn", () => bot.chat("hello from Dripleaf"))
await bot.connect()
```

In a workspace checkout, `examples/offline-bot` is a runnable project; run `bun run --cwd examples/offline-bot src/index.ts localhost 25565`. Set `MC_USERNAME` to change its offline name, or `MS=1` to use its Microsoft-auth example.

### What an action returning means

When an action sends a packet, a successful return means it passed the bot's local checks and handed the packet to the connection. It does not mean the server accepted the action. Some actions also update local predictions before the server replies. If your bot needs confirmation, subscribe to the relevant server event before sending the action; the chest example below shows how.

## Recipes

### Respond to a slash command

Register the listener before connecting so the bot cannot miss the incoming message. The message text is the server's chat text, so keep any command policy appropriate to your server.

```ts
bot.on("message", ({ text }) => {
  if (text === "!ping") bot.chat("/say pong")
})
```

`bot.chat()` sends slash-prefixed text as a command.

### Open a chest and wait for its contents

Use a known position in a loaded chunk. `blockAt()` returns `undefined` when that chunk is not loaded or the position has no known block; it does not load chunks. Attach the event wait before sending the interaction, since the server can reply quickly.

```ts
import { ChestBlock } from "dripleaf"

const center = { x: 12, y: 64, z: 8 }
await bot.world.waitForChunk(center, { timeout: 5_000 })
const chest = bot.world.findBlock("chest", { center, radius: 4 })
if (!(chest instanceof ChestBlock)) throw new Error("chest is not known at this position")

const opened = bot.waitFor("openScreen", { timeout: 5_000 })
const contents = bot.waitFor("inventory", {
  predicate: ({ windowId }) => windowId !== 0,
  timeout: 5_000,
})
chest.open()
await opened

const chestContents = await contents
console.log(`received ${chestContents.slots.length} slots`)
console.log("active window:", bot.window?.containerId)
```

`ChestBlock.open()` sends an interaction; it does not guarantee the server opens the chest. The inventory event is the authoritative contents update; do not treat locally predicted state or the immediate return from an action as server confirmation. On servers with permissions, use a permitted account; offline auth may require the server's `online-mode=false` configuration. The block must also be in reach and the server must allow the interaction.

### Equip a tool in the main hand

With no container open, find the tool by name and swap it into the selected hotbar slot:

```ts
import { ClickMode } from "dripleaf"

const pickaxe = bot.inventory.find("iron_pickaxe")
if (!pickaxe || bot.window) throw new Error("pickaxe missing or a window is open")
const selected = bot.inventory.selectedSlot
if (pickaxe.stack !== bot.inventory.hotbar[selected]) {
  bot.inventory.click(pickaxe.slot, ClickMode.NumberKey, { key: selected })
}
```

The click can change the local inventory prediction immediately. If you need proof the server accepted the swap, verify it separately.

### Join and reconnect bots gradually

```ts
import { createSwarm } from "dripleaf"

const swarm = createSwarm({
  options: [
    { host: "localhost", username: "Builder" },
    { host: "localhost", username: "Helper" },
  ],
})
swarm.on("error", ({ bot, event }) => console.error(bot.username, event.message))
swarm.manageConnections({ concurrency: 1, joinDelay: 500, reconnectDelay: 5_000 })
// When finished: swarm.dispose()
```

Connection management covers members present when it starts. Omit `reconnectDelay` to join once. The returned stop function cancels queued joins, pending attempts, and retries without disconnecting already connected bots; `swarm.dispose()` also disconnects the bots.

See [docs/api.md](docs/api.md) for the typed API reference and [docs/plugins.md](docs/plugins.md) for plugins.
