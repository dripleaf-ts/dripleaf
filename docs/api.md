# Dripleaf Bot API

To verify release packaging without publishing, run `bash scripts/package-smoke.sh` with Bun and npm installed. It packs the workspace packages and installs them into a temporary consumer.

Complete reference for the `dripleaf` package (Bot + Client). For setup, see the [README](../README.md). For plugin mechanics, see [plugins.md](plugins.md).

Everything here is synchronous and low-level: actions send protocol intent and return immediately. They never wait for the server to confirm. Observe events and world state to decide what happened.

## createBot(options)

Creates a bot. Does not connect — call `bot.connect()`.

```ts
import { createBot } from "dripleaf"

const bot = createBot({
  host: "localhost", // required
  port: 25565, // default 25565
  username: "MyBot", // offline name; ignored when auth is given
  plugins: [], // Plugin<Bot>[] loaded at construction
  physics: true, // default; false disables local movement simulation
  connectTimeout: 30000, // ms, includes auth; unset = no timeout
  locale: "en_US",
  viewDistance: 8,
  chatSigning: true, // default on for account-backed auth; false disables
  chatSessionRefresh: true,
  autoTransferReconnect: false, // reconnect automatically on transfer packets
  transferIntent: 3, // handshake next-state for transfer reconnects (3 = configuration, vanilla transfer fast path; 2 = login)
})
```

With Microsoft auth, pass `auth: new MicrosoftAuth({ cacheFile, onDeviceCode })`.

`handshakeHost` is optional. `host` and `port` determine where the TCP connection goes; `handshakeHost` is the server name sent inside Minecraft's handshake. Leave it unset unless a proxy routes by hostname. For example, `{ host: "127.0.0.1", handshakeHost: "play.example.com" }` connects to localhost but asks the proxy for `play.example.com`.

Pass `resourcePackHandler(pack, respond)` to send your own `ResourcePackStatus` replies. Your handler owns the status and timing. Dripleaf never downloads resource packs; without a handler, it automatically reports them as accepted, downloaded, and loaded. The `resourcePack` event fires in either case.

## Connection

### bot.connect(signal?) → Promise<AuthProfile>

Connects and resolves with the profile (`{ username, uuid, accessToken? }`) once the bot spawns. Rejects on disconnect/kick/timeout or when the optional `AbortSignal` is aborted. An already-aborted signal rejects without starting authentication; aborting during authentication or connection cancels that attempt. The signal is detached when the attempt settles and does not affect later connects. Safe to call again after `quit()`.

### bot.quit(reason = "quit")

Disconnects, stops physics, unloads plugins. Safe to call when already disconnected.

### entity.queryNbt() / block.queryNbt() → Promise<NbtValue>

Asks the server for the attached entity/block's NBT. Resolves with the returned tag (rejects after 15s or on disconnect).

## Events

Subscribe with `bot.on(event, listener)` or `bot.once(event, listener)`. `bot.off(event, listener)` unsubscribes. Listeners that throw emit `pluginError` (and `error`) without breaking other listeners.

| Event                                                                                        | Payload                                               | Description                                                                      |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------- |
| `spawn`                                                                                      | `{ entityId, dimension, ...login }`                   | Bot entered play state                                                           |
| `position`                                                                                   | `PositionUpdate`                                      | Server teleport (absolute or resolved relative)                                  |
| `respawn`                                                                                    | `{ worldState, copyMetadata }`                        | Dimension change / respawn                                                       |
| `chunk` / `unloadChunk`                                                                      | `ChunkData` / `{ x, z }`                              | Chunk loaded / unloaded                                                          |
| `updateLight`                                                                                | `UpdateLight`                                         | Partial light update for a chunk                                                 |
| `blockChange` / `multiBlockChange`                                                           | `{ position, stateId }` / section update              | Block(s) changed                                                                 |
| `blockChangedAck`                                                                            | `{ sequence }`                                        | Server acked a block prediction                                                  |
| `message`                                                                                    | `{ text, component, kind, senderName?, senderUuid? }` | Any chat line; `kind` is `chat`/`system`/`actionbar`                             |
| `chatSessionReady`                                                                           | `{ sessionId }`                                       | Server accepted our signed-chat session; safe to send signed chat                |
| `playerInfo` / `playerRemove`                                                                | player update / `{ players }`                         | Tab list changes                                                                 |
| `health`                                                                                     | `{ health, food, saturation }`                        | Vitals changed                                                                   |
| `death`                                                                                      | `{ message, playerId }`                               | A player died (check `playerId` against `bot.entityId`)                          |
| `experience`                                                                                 | `{ progress, level, total }`                          | XP changed                                                                       |
| `abilities`                                                                                  | `{ flags, flyingSpeed, walkingSpeed }`                | Server-side abilities (flying syncs automatically)                               |
| `gameState`                                                                                  | `{ reason, value }`                                   | 3 = gamemode change, 5 = immediate respawn                                       |
| `time`                                                                                       | `{ gameTime, clocks }`                                | World time                                                                       |
| `spawnPosition`                                                                              | `{ dimension, location, yaw, pitch }`                 | Default spawn point                                                              |
| `spawnEntity` / `entityDestroy`                                                              | add-entity data / `{ entityIds }`                     | Entity lifecycle                                                                 |
| `entityMove` / `entityTeleport` / `entityVelocity`                                           | move data                                             | Entity motion (deltas in blocks)                                                 |
| `entityPositionSync`                                                                         | sync packet                                           | Authoritative entity position (incl. self)                                       |
| `entityMetadata`                                                                             | `{ entityId, entries }`                               | Metadata changed (`entries` null if undecodable)                                 |
| `playerLookAt`                                                                               | look-at packet                                        | Server turned our view (applied to physics)                                      |
| `hurtAnimation` / `damageEvent`                                                              | packet data                                           | Damage taken/dealt (also stored: `bot.lastHurtAnimation`, `bot.lastDamageEvent`) |
| `animate` / `entityEvent` / `itemPickup`                                                     | packet data                                           | Entity animation/status/pickup events                                            |
| `rotateHead` / `passengers` / `entityLink`                                                   | packet data                                           | Head yaw, riders, leashes                                                        |
| `mountScreenOpen`                                                                            | `{ containerId, inventoryColumns, entityId }`         | Horse inventory screen opened (`bot.mountScreenEntityId`)                        |
| `setCamera`                                                                                  | `{ cameraId }`                                        | Spectator camera entity (also `bot.cameraEntityId`)                              |
| `vehicleMove` / `minecartMove`                                                               | vehicle sync data                                     | Server corrections for ridden vehicles / remote minecarts                        |
| `openBook`                                                                                   | `{ hand }`                                            | Book opened                                                                      |
| `openScreen` / `containerClose` / `containerData`                                            | window data                                           | Container lifecycle (`bot.openContainer`)                                        |
| `inventory` / `slot` / `playerInventory` / `cursorItem` / `heldSlot`                         | slot data                                             | Inventory sync (slot −1 = cursor)                                                |
| `merchantOffers`                                                                             | offers packet                                         | Villager offers (copied onto the open `Villager`)                                |
| `recipeBookAdd` / `recipeBookRemove` / `recipeBookSettings`                                  | book data                                             | Recipe book (`bot.recipeBook`)                                                   |
| `updateRecipes`                                                                              | `{ itemSets, stonecutter }`                           | Datapack/stonecutter recipes (`bot.recipeBook.updateRecipesData`)                |
| `advancements` / `advancementTab`                                                            | packet data                                           | Advancement progress (`bot.advancements`)                                        |
| `stats`                                                                                      | `{ stats }`                                           | Statistics (`bot.statistics`)                                                    |
| `scoreboardObjective` / `scoreboardScore` / `scoreboardDisplay` / `scoreboardReset` / `team` | packet data                                           | Scoreboard (`bot.scoreboard`)                                                    |
| `bossBar`                                                                                    | bar data                                              | Boss bars (`bot.bossBars`)                                                       |
| `tabList` / `title` / `subtitle` / `titlesAnimation` / `clearTitles`                         | packet data                                           | HUD text                                                                         |
| `worldBorder`                                                                                | border state                                          | World border (`bot.worldBorder`, incl. lerp fields)                              |
| `sound` / `soundEntity` / `stopSound`                                                        | packet data                                           | Sounds (`bot.worldEvents`, resolved names + active-sound pruning)                |
| `particles` / `explosion` / `blockEvent` / `levelEvent`                                      | packet data                                           | World feedback (`bot.worldEvents`)                                               |
| `tickingState` / `tickingStep`                                                               | packet data                                           | /tick state                                                                      |
| `attributes` / `mobEffect` / `removeMobEffect` / `equipment`                                 | packet data                                           | Self entity state (attack/movement speed derived)                                |
| `cooldown`                                                                                   | `{ group, duration }`                                 | Item cooldown started (`bot.itemCooldowns`: group → expiry epoch ms)             |
| `blockDestruction` / `projectilePower`                                                       | packet data                                           | Crack progress / projectile charge                                               |
| `waypoint`                                                                                   | waypoint packet                                       | Locator-bar waypoint add/update/remove (`bot.waypoints`)                         |
| `gameRuleValues` / `changeDifficulty` / `lowDiskSpaceWarning`                                | packet data                                           | Server rules (`bot.gameRules`, `bot.difficulty`)                                 |
| `customPayload`                                                                              | `{ identifier, data }`                                | Plugin-channel message from server                                               |
| `openSignEditor`                                                                             | `{ position, slot }`                                  | Sign editor opened (slot 0 = front)                                              |
| `dialog`                                                                                     | `Dialog \| null`                                      | Dialog shown/cleared (`bot.flows.dialogs`)                                       |
| `resourcePack`                                                                               | `ResourcePackInfo`                                    | Server offered a resource pack                                                   |
| `commands`                                                                                   | command tree packet                                   | Server command tree (`bot.commandRegistry`)                                      |
| `tags`                                                                                       | tags packet                                           | Tag sync applied                                                                 |
| `registry`                                                                                   | registry packet                                       | Registry sync                                                                    |
| `configurationStart` / `configurationEnd`                                                    | —                                                     | Reconfiguration phase boundaries                                                 |
| `keepAlive`                                                                                  | `{ id }`                                              | Echoed automatically                                                             |
| `compression` / `encrypted`                                                                  | threshold / —                                         | Transport upgrades                                                               |
| `login`                                                                                      | profile                                               | Authenticated                                                                    |
| `packet`                                                                                     | `{ name, state, id, data, payload }`                  | Every decoded packet (raw fallback for unknown)                                  |
| `packetError`                                                                                | `{ state, id, error, payload }`                       | A packet failed to decode/handle                                                 |
| `pluginError`                                                                                | `{ error, event }`                                    | A listener or plugin cleanup threw                                               |
| `error`                                                                                      | `Error`                                               | Connection/internal errors (also covers listener throws)                         |
| `kick`                                                                                       | `{ reason, text }`                                    | Server kicked us                                                                 |
| `end`                                                                                        | `{ reason? }`                                         | Connection closed                                                                |
| `transfer` / `reconnect`                                                                     | `{ host, port }`                                      | Transfer packet / auto-reconnect starting                                        |

The `packet` event emits decoded packet _instances_ for known packets (raw info objects for unknown ones) — narrow with `instanceof` for typed payloads.

## Properties

Read position, velocity, and ground contact from `bot.player` after spawn. `bot.physics` is the local simulator, not the normal way to read player state.

```ts
const player = bot.player
if (player) {
  console.log(player.position, player.velocity, player.onGround)
}
```

| Property                                                         | Description                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bot.world`                                                      | `World`: chunk map + block/biome/light lookups                                                                                                                                                                                                                             |
| `bot.physics`                                                    | Player physics state (`position`, `velocity`, `yaw`, `pitch`, `onGround`, `fallFlying`, `flying`, `noclip`, `airSupply`, ...). Frozen while the current chunk is unloaded                                                                                                  |
| `bot.inventory`                                                  | Player inventory: `slots` (46, menu-indexed), readonly live `hotbar` (0–8), named `armor` (`boots`, `leggings`, `chestplate`, `helmet`) and `offhand` views, `selectedSlot`, `cursor`, `windows`, `stateIds`, `data`; typed click, drag, drop and creative-slot operations |
| `bot.openContainer`                                              | Currently open container `{ containerId, menuType, title }` or undefined                                                                                                                                                                                                   |
| `bot.entities`                                                   | Tracked rich entities by runtime id (`Map<number, Entity>`); `bot.player` is the own entity when spawned                                                                                                                                                                   |
| `bot.entityState` / `bot.entityTracking`                         | Raw per-entity state stores                                                                                                                                                                                                                                                |
| `bot.heldItem`                                                   | Selected hotbar stack (falls back to main-hand equipment); `bot.inventory.held?.item.name` gives its item name                                                                                                                                                             |
| `bot.window`                                                     | Current actionable window object with `containerId`, `menuType`, `click(slot, mode)` and `close()`; same object until replaced/closed, undefined when none is active. Old handles cannot act after replacement, including reuse of a container ID.                         |
| `bot.position`                                                   | Feet position (kept in sync with physics)                                                                                                                                                                                                                                  |
| `bot.entityId`, `bot.profile`, `bot.username`                    | Own identity                                                                                                                                                                                                                                                               |
| `bot.health` / `bot.food` / `bot.saturation` / `bot.dead`        | Vitals (`dead` is derived from health ≤ 0)                                                                                                                                                                                                                                 |
| `bot.experienceLevel` / `experienceProgress` / `totalExperience` | XP state                                                                                                                                                                                                                                                                   |
| `bot.gameMode`                                                   | `"survival" \| "creative" \| "adventure" \| "spectator"` (synced from login, game events, player info, respawn)                                                                                                                                                            |
| `bot.dimension` / `bot.worldName`                                | Current dimension                                                                                                                                                                                                                                                          |
| `bot.spawnPosition`                                              | Last server-sent default spawn                                                                                                                                                                                                                                             |
| `bot.cameraEntityId` / `bot.mountScreenEntityId`                 | Spectator camera / horse screen entity                                                                                                                                                                                                                                     |
| `bot.chatSessionReady`                                           | Whether the server accepted our chat session                                                                                                                                                                                                                               |
| `bot.waypoints` / `bot.gameRules` / `bot.difficulty`             | Server-sent waypoint/rule/difficulty state                                                                                                                                                                                                                                 |
| `bot.maps`                                                       | `Map<mapId, MapState>` (128×128 color buffer + decorations)                                                                                                                                                                                                                |
| `bot.recipeBook`                                                 | Recipe book entries + settings (`place(id)`, `findSmeltingRecipes`, ...)                                                                                                                                                                                                   |
| (villager).offers                                                | Per-villager trade offers/state — see Entities                                                                                                                                                                                                                             |
| `bot.scoreboard` / `bot.statistics` / `bot.advancements`         | Scoreboard, stats counters, advancement progress                                                                                                                                                                                                                           |
| `bot.environment`                                                | World clocks, time, weather, ticking state                                                                                                                                                                                                                                 |
| `bot.worldEvents`                                                | Recent sounds/particles/explosions/block events (capped history, `activeSounds` pruned by stop packets)                                                                                                                                                                    |
| `bot.blockPrediction`                                            | Block-change predictions (`predictDig`, `predictPlace`, `ack`)                                                                                                                                                                                                             |
| `bot.combat`                                                     | Attack cooldown state (`attackSpeed` synced from server attributes)                                                                                                                                                                                                        |
| `bot.controls`                                                   | Current control states (`forward`, `backward`, `left`, `right`, `jump`, `sprint`, `sneak`)                                                                                                                                                                                 |
| `bot.itemTags`                                                   | Synced item tags (+ shared `defaultItemTags` kept in sync)                                                                                                                                                                                                                 |
| `bot.itemCooldowns`                                              | Item cooldown groups → expiry epoch ms                                                                                                                                                                                                                                     |
| `bot.connection`                                                 | Raw typed transport: `bot.connection.send(packet)`                                                                                                                                                                                                                         |
| `bot.flows`                                                      | Cookies, resource packs, dialogs, server links, transfer                                                                                                                                                                                                                   |
| `bot.plugins`                                                    | Loaded plugins                                                                                                                                                                                                                                                             |
| `bot.state`                                                      | Protocol state (`handshaking`/`login`/`configuration`/`play`)                                                                                                                                                                                                              |
| `bot.flyingSpeed` / `bot.walkingSpeed`                           | Last server-sent ability speeds                                                                                                                                                                                                                                            |

## Chat and commands

- `bot.chat(message)` — sends chat, or a command when it starts with `/`. Signed automatically when a chat session is ready (unsigned before that, without consuming the chain).
- `client.waitFor(event, { predicate, timeout, signal })` — waits for a matching event (30-second default); rejects on timeout, abort, predicate error, or disconnect.
- `client.onPacket(PacketClass, handler)` — handles only decoded packets of that class; the raw `packet` event remains available.
- `client.offPacket(PacketClass, handler)` — removes the matching typed packet listener.
- `bot.signChatMessage(message)` — low-level: returns the signed fields without sending (consumes a chain index — prefer `chat()`).
- `bot.refreshChatSession()` — force-refresh the managed chat certificate.
- `bot.enableChatSigning(session?)` — take manual control of chat signing with your own `ChatSession`.
- `bot.sendChatSessionUpdate()` — re-send the current session to the server.
- `bot.commandRegistry?.parse(input)` — parse against the server's command tree.

Command suggestion packets remain available through typed packet listeners (`onPacket`/`offPacket`) and the raw `packet` event; there is no high-level request/correlation API.

## Movement and physics

The bot simulates movement at 20 Hz by default. Set `physics: false` to turn off local player and vehicle simulation. The bot still applies server position updates and sends protocol tick-end packets.

`bot.on("tick", listener)` runs after each completed client tick, including when `physics: false`. This is the bot's local tick, not a server acknowledgment. Use `await bot.waitForTicks(5)` to wait for five future ticks, or omit the count to wait for one. The wait rejects on disconnect, abort, or timeout (30 seconds by default); pass `{ signal, timeout }` as the second argument to override cancellation or timing.

- `bot.movement.setControls({ forward: true, sprint: true })` — update any of `forward`, `backward`, `left`, `right`, `jump`, `sprint`, and `sneak` in one player-input packet.
- `bot.movement.clearControls()` — release all controls.
- `bot.look(yaw, pitch)` / `bot.lookAt(point)` — set view (pitch clamped to ±90).
- `bot.movement.setFlying(flying)` — creative flight toggle (spectator always flies). Jump = up, sneak = down while flying.
- `bot.movement.startFallFlying()` → `boolean` — start gliding if airborne (also clears automatically on landing).
- `bot.teleportToEntity(uuid)` / `bot.spectate(entityId | null)` — spectator camera actions (spectator gamemode).

While riding, player walking is replaced by vehicle handling: boats simulate locally (`tickBoat`), minecarts and living mounts follow the server-tracked position, horses jump with the vanilla charge sequence (hold jump, release). Note: dedicated 26.3 servers currently never execute horse jumps (server-side regression in Mojang's build — affects vanilla clients too).

## Blocks

`bot.world.blockAt(x, y, z)` or `bot.world.blockAt({ x, y, z })` → a specialized `Block` or `undefined` when the chunk isn't loaded (out-of-range Y returns air). `bot.raycast(distance?)` raycasts from the player's eye position. Every block has:

- `position`, `stateId`, `name`, `solid`, `x`, `y`, `z`
- `startDigging(face = 1)`, `finishDigging(face = 1)`, `abortDigging(face = 1)` — send one action each; you own dig timing and swings
- `use(options?)` — interact (right-click). Options: `{ face, hand, cursor, insideBlock, worldBorderHit, sequence }`, or positional `use(face, hand)`.
- `place(options?)` — place the held item against this block (same options)
- `open(options?)` — only on `OpenableBlock` (`ContainerBlock`, `ChestBlock`, `WorkstationBlock` subclasses returned for those blocks)
- `SignBlock` / `HangingSignBlock` add `updateText(lines, slot = 0)` (slot 0 = front, 1 = back; four lines are sent).
- `AnvilBlock` adds `rename(name)`; `BeaconBlock` adds `setEffect(primary, secondary = null)` (effect registry ids; beacon payment is server-consumed).

`bot.world` additionally: `blockAt`, `getBiome`, `getSkyLight`, `getBlockLight`, `getLightLevel` (max of both; `null` when unloaded/out of range), `isLoadedAt`, `loadChunk`/`unloadChunk`, `getBlockEntity`/`setBlockEntity`, `applyLightUpdate`.

## Registries

Static registries are exported from `dripleaf` (and `@dripleaf/registry` / `@dripleaf/protocol`):

- `Items.byId[id]?.name`, `Items.byName[name]?.id` (accepts an optional `minecraft:` prefix), `Items.all`, `Items.length`.
- `Blocks.byName[name]` / `Blocks.byStateId[id]` → `{ min, max, name, shape, solid }`, `Blocks.all`.
- `BlockStates.byId[stateId]` → `{ id, name, properties, collisionBoxes, outlineBoxes }` or `undefined` for unknown ids, `BlockStates.count`.
- `EntityTypes`, `Biomes`, `Attributes`, `MobEffects`, `Menus`, `Particles`, `ComponentTypes` — same `{ all, byId, byName, length }` shape.
- `MetadataLayouts.byId[id]`, `MetadataLayouts.byName[name]`, and `MetadataLayouts.base` fallback — entity metadata layouts.
- `packetClassFor(state, direction, id)?.name` — packet class lookup by wire id.

Server-supplied registries live on `bot.registryData`. For example, `bot.registryData.entries("minecraft:worldgen/biome")` returns a snapshot of the server's biome entries.

## Entities

- `bot.entities.get(id)` → tracked `Entity` or undefined. Entities expose identity, motion, metadata fields, equipment, effects, attributes, riding/leash state, and (when attached) `attack()` and `interact({ hand, offset, sneaking })`. `bot.player` is the same object as `bot.entities.get(bot.entityId)`, and carries player health, food, saturation, and game mode.
- `Villager` (villagers and wandering traders alike) adds `open(options)` (merchant GUI) plus the trading API below. Plain entities have no `open`.
- `bot.entities.get(id)?.attack()` / `.interact()` — attack/interact by id.

## Inventory and containers

Player inventory slots are **menu-indexed** (hotbar = 36–44, main = 9–35, armor = 5–8, offhand = 45), matching click packets.

Inventory actions can predict local changes immediately. For server confirmation, register a wait before sending the action, and match the expected window and update (for example, the slot and its new stack). The [chest recipe](../README.md#open-a-chest-and-wait-for-its-contents) shows how to correlate a screen with its full `inventory` update.

- `bot.inventory.click(slot, mode, options?)` — typed `ClickMode` only (`Left`, `Right`, `Shift`, `NumberKey`, `Drop`, `DoubleClick`, `Clone`); NumberKey accepts `key: 40` to swap with offhand. Drag is compound; use `bot.inventory.drag(slots, kind)`.
- `bot.window?.click(slot, mode)` / `bot.window?.close()` — act on the currently open window without passing its container ID. A stale window handle cannot click a replacement window.
- `bot.inventory.drop(all = false)` — throw the held stack (or one item); `bot.inventory.selectHotbar(slot)` changes the selected hotbar slot.
- `bot.inventory.setCreativeSlot(inventorySlot, item)` — creative-mode direct slot set. Slot is an **inventory** index (0–8 hotbar, 9–35 main, 36–39 armor, 40 offhand).
- `bot.clickContainerButton(buttonId, containerId?)` — menu buttons (enchanting, stonecutter, beacon GUI, ...).
- `bot.pickBlock(position, includeData?)` / `bot.pickEntity(entityId, includeData?)` — creative pick-block/pick-entity.
- Bundle interactions are modeled in prediction: click a bundle with an item to insert, right-click a bundle to extract the last item, left-click to take the whole bundle. `bot.selectBundleItem(slotId, selectedIndex)` tells the server the selected bundle slot.
- `bot.heldItem` reads the selected hotbar slot (falls back to main-hand equipment); item names come from `bot.inventory.held?.item.name`.

Recipes and trading:

- `bot.recipeBook.entries` — display-id → entry map. `find*` helpers search by result/ingredient.
- `bot.recipeBook.place(displayId, shiftDown?)`, `bot.recipeBook.markSeen(displayId)`, `bot.recipeBook.setSettings(bookType, open, filtering)` — ids are numeric display ids from `recipe_book_add`.
- `bot.recipeBook.canSmelt(menuType, itemId)`, `findSmeltingRecipes(menuType)`.
- `bot.recipeBook.updateRecipesData` — last `update_recipes` packet (item sets + stonecutter entries).
- Trading lives on the `Villager` instance: `villager.offers`, `villager.villagerLevel`, `villager.validate(index)`, `villager.trade(index, shift?)`, `villager.tradeChecked(...)`, `villager.findCheapest(itemId)`, `villager.select(index)`. Open the villager first (`villager.open()`); offers populate from `merchantOffers` events.

## Items and books

- `bot.useItem(hand = 0)` — use held item.
- `bot.swingArm()` — swing main hand.
- `bot.editBook(pages, title, slot)` — write/sign a book (slot = inventory slot being edited).

## Plugins

Plugins are functions that accept a bot and optionally return a cleanup function. Pass them in `createBot({ plugins })` or `bot.use(plugin)`. To unload one, pass the same function to `bot.unloadPlugin(plugin)`. See [plugins.md](plugins.md).

## Raw packets

`bot.connection.send(packet)` sends any serverbound packet class instance (direction-checked at compile time). Every packet is its own class with static `id`/`state`/`direction`/`name`, `toBuffer()` and `Class.fromBuffer(bytes)`. See the README's packet-class section.

Custom payloads: `bot.connection.send(new PlayServerboundCustomPayloadPacket({ identifier, data }))`; inbound arrives as the `customPayload` event.

## Dialogs

`bot.flows.dialogs.current` is the open dialog (or `null`); the `dialog` event fires on show/clear. `bot.clickDialog(id, payload?)` sends a custom click action. Dialog buttons carry parsed `label`, `tooltip`, `width`, and raw `action` NBT.

## Auth

- `new OfflineAuth(username)` — offline-mode account (UUIDv3).
- `new MicrosoftAuth({ cacheFile, onDeviceCode, fetch? })` — device-code flow with refresh-token caching. Managed chat signing turns on automatically for account-backed auth; wait for `chatSessionReady` before sending signed chat on secure servers.
- `pingServer({ host, port, timeout? })` (imported from `dripleaf`) — status query returning `{ version, players, description, favicon?, latency }`.

## Limits

- One protocol version: Minecraft 26.3 (777).
- No pathfinding in core (plugin territory).
- Resource-pack downloading is caller-owned.
- Actions never wait for confirmation — check state/events yourself.
- Dynamic light updates are only as fresh as the server's packets (26.3 servers send light on chunk load; placed light sources may not broadcast updates).
