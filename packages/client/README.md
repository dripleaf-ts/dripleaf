# @dripleaf/client

The connection: socket, compression, encryption, state machine, decoded events and the plugin loader.

```ts
import { Client, OfflineAuth } from "@dripleaf/client"

const client = new Client({ host: "localhost", auth: new OfflineAuth("Player") })
await client.connect()
```

It intentionally stops at the protocol. World, physics, inventory and actions live in `dripleaf`, which composes this package.
