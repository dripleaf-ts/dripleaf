# Dripleaf

A TypeScript Minecraft bot + protocol library. Inspired by [azalea](https://github.com/azalea-rs/azalea), but shaped like a small, typed, plugin-first bot framework.

Supports only 26.3.

This repo is fully AI-slop, this was a personal project however life got the better of me and I still wanted to see a finished project so I had a swarm of agents take over the project and this is what came out of it. I decided to release this after I made a test bot and it wasn't actually that bad however if you asked me what file does what, I wouldn't have an answer for you.

This is also fully experimental and when I have some freetime, a lot of the APIs will change with no back-parity so I don't recommend using it as of now and more just develop it until it looks good before trying to use it.

To set your expectations, I want to make it fully clear that I have no care in the world for this project until it looks good so there is no saying that this project will get updates or someone will merge your PRs at all however they are welcome and I will try my best to get to them but life is life.

## Quick start

Start a local Minecraft 26.3 server in offline mode. Then, from the repository root, run these commands with Bun 1.4.5 or newer:

```sh
bun install
bun run --cwd examples/offline-bot src/index.ts localhost 25565
```

The example joins as `DripleafBot`, prints chat and health, and says hello on spawn. Set `MC_USERNAME` to change its offline name. Offline auth requires a server that allows offline players.

To try Microsoft device-code auth instead, set `MS=1` before running the same command. Follow the device-code instructions printed by the auth flow and complete sign-in with an account that can join the server. The example caches refresh tokens at `~/.cache/dripleaf/microsoft.json`; treat that file as a credential and do not share it. `MC_USERNAME` only controls the offline account name and has no effect with Microsoft auth.

### Install from Git in your own project

From the root of your Bun project's Git repository, add Dripleaf as a submodule:

```sh
git submodule add https://github.com/dripleaf-ts/dripleaf.git vendor/dripleaf
```

Merge these entries into your project's `package.json`, keeping any existing workspaces and dependencies:

```json
{
  "workspaces": ["vendor/dripleaf/packages/*"],
  "dependencies": {
    "dripleaf": "workspace:*"
  }
}
```

Run `bun install`, then `import { createBot } from "dripleaf"`. Bun links Dripleaf and its sibling packages from the checked-out source. Use the same `workspace:*` dependency syntax if you also import a package like `@dripleaf/protocol` directly.

Commit the submodule pointer and Bun lockfile with your project. On a fresh clone, use `git clone --recurse-submodules` or run `git submodule update --init` before `bun install`. The committed pointer pins the Dripleaf version. A plain Git URL dependency points at the private workspace root, so it does not install the bot package directly.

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

Run this after spawn with no other container open or interaction in flight. Replace the coordinates with those of a chest within reach. `waitForChunk()` waits for a chunk to arrive; it doesn't request one. Register both event waits before sending the interaction, since the server can reply quickly.

```ts
import { ChestBlock, Menus } from "dripleaf"

const position = { x: 12, y: 64, z: 8 }
await bot.world.waitForChunk(position, { timeout: 5_000 })
const chest = bot.world.blockAt(position)
if (!(chest instanceof ChestBlock)) throw new Error("chest is not known at this position")
if (bot.window) throw new Error("close the current window first")

const controller = new AbortController()
const options = { timeout: 5_000, signal: controller.signal }
const singleChest = Menus.byName.generic_9x3?.id
const doubleChest = Menus.byName.generic_9x6?.id
let screen: typeof bot.openContainer

try {
  const opened = bot.waitFor("openScreen", {
    ...options,
    predicate: (event) => {
      if (event.menuType !== singleChest && event.menuType !== doubleChest) return false
      screen = event
      return true
    },
  })
  const contents = bot.waitFor("inventory", {
    ...options,
    predicate: ({ windowId }) => screen?.containerId === windowId && bot.openContainer === screen,
  })
  const [openedScreen, inventory] = await Promise.all([opened, contents, Promise.resolve().then(() => chest.open())])
  const chestSlots = inventory.slots.slice(0, openedScreen.menuType === singleChest ? 27 : 54)
  console.log(`received ${chestSlots.length} chest slots`)
} finally {
  controller.abort()
}
```

`ChestBlock.open()` sends an interaction. The matching inventory event confirms the contents of the active window, but the screen packet doesn't identify the block that caused it. Keep container interactions serialized and account for unsolicited screens on your server. The inventory packet also includes player inventory slots, which the recipe leaves out.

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
