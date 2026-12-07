# @dripleaf/auth

Offline and Microsoft authentication.

```ts
import { OfflineAuth, MicrosoftAuth } from "@dripleaf/auth"
```

`OfflineAuth` is a username and a UUID v3, good for local servers. `MicrosoftAuth` runs the device-code flow, then Xbox Live, XSTS, the Minecraft session server and a refresh-token cache. Tokens are stored wherever you point `cacheFile`.
