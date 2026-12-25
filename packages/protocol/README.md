# @dripleaf/protocol

Minecraft 26.3 / protocol 777. Packet classes, framing, compression, AES/CFB8, brigadier and the codecs for payload types.

```ts
import { PlayServerboundChatPacket } from "@dripleaf/protocol/packets"
```

Each packet is a class with static `id`/`state`/`direction`/`name` and its own `read`/`write`. Decode with `Class.fromBuffer(bytes)`, encode with `packet.toBuffer()`.

Use `dripleaf/packets` for packet classes from bot applications, or `@dripleaf/protocol` when building protocol-level tooling.
