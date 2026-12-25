# Architecture

The repo is split into layers, and imports only go one way: down.

```
codec        Reader/Writer, Vec3, array helpers
nbt          NBT tags and conversion                -> codec
chat         chat components, translations          (no deps)
registry     block/item/entity/component data       (no deps)
components   item stacks, data components            -> codec, nbt, registry
protocol     packets, framing, AES, brigadier        -> all of the above
auth         offline + Microsoft auth                (no deps)
client       connection, events, plugins             -> protocol, auth
bot          public `dripleaf` package               -> client, auth, protocol, registry
```

The point is simple: a change to packet code shouldn't touch the bot, and the bot shouldn't know how CFB8 works.

## Public API conventions

- Common bot tasks start with `createBot`, named events, and bot methods such as `chat`; world lookups use `bot.world.blockAt`.
- A packet class owns its wire codec and payload type. Packet listeners infer their payload type from the class.
- Plugins are functions that receive a typed host and can return cleanup. Managed plugins subscribe with `on`; their setup listeners are removed on unload.
- Each mutable store has one owner and a lifecycle. Packet handlers translate server updates into state changes and events at the appropriate layer.

## Packets

One class per packet, one file per class:

```
packets/<state>/<direction>/<name>.ts
```

Every class extends `Packet<PacketData>` from `packets/packet.ts`. The subclass declares `static id`, `state`, `direction` and `name`; the base class turns those into instance getters so a packet can be passed straight to `send`. It also supplies `toBuffer()` and `fromBuffer()`.

The registry isn't hand-maintained any more. Each state has a barrel, each direction has one under it, and `packets/registry.ts` does `Object.values` over the five states. Add a class file to the direction barrel and it's registered.

`packet-payloads.ts` has the shared codecs for payload types. `@dripleaf/codec` has the byte-level primitives. The names are close, but the split is deliberate: one is about Minecraft data, the other about bytes.

## Conventions

- Packet payloads are plain object types (`type PacketData = {...}`). Reusable values that need behavior are classes: `Vec3`, `ItemStack`, `ChunkData`.
- Sending is `client.connection.send(packet)` or `bot.connection.send(packet)`, always with a class instance. `connection.sendRaw` is the escape hatch for packets without a codec.
- Incoming packets are decoded by class: `packetClassFor(state, "toClient", id)?.read(reader)`.
- Events carry decoded data. The `packet` event emits typed packet instances (raw info for unknown packets).

## Imports

For bots and plugins, the umbrella package is the one to use:

```ts
import { createBot } from "dripleaf"
import { PlayClientboundKeepAlivePacket } from "dripleaf/packets"
```

Protocol and tooling code can take a narrower path:

```ts
import { PlayServerboundChatPacket } from "dripleaf/packets"
import { Reader, Writer } from "dripleaf/codec"
```

For consumers building their own layers, `dripleaf/world`, `dripleaf/entities`,
`dripleaf/inventory`, `dripleaf/physics`, `dripleaf/commands`, `dripleaf/swarm`,
and `dripleaf/local` expose the matching bot domains. The root entry remains the
convenient umbrella for existing applications; domain entry points let libraries
depend on only the APIs they use.

## Client

`Client` owns the socket and the state machine. It decodes a frame once, emits `packet`, then hands the data to `dispatchPacket`. The dispatch modules under `client/src/dispatch/` are grouped by domain (login, configuration, world, entities, chat, play, ui) so a 100-case switch doesn't live in one file.

Login and configuration quirks that aren't really "transport" — cookies, resource pack acknowledgements (no download), transfers — live in `ProtocolFlows`.

## Bot

`Bot` is the composition root: it wires the client to world, entities, inventory, physics and the action helpers. Physics advances from a 20 Hz timer; everything else is event driven.

## Adding a packet

1. Add the class under `packets/<state>/<direction>/`.
2. Export it from that direction's `index.ts`.
3. Add a golden vector in `tests/golden.test.ts` if the codec is new or fiddly.
4. Run `bun run check`. There is no second registry to update.
