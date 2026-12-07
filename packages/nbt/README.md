# @dripleaf/nbt

Reads and writes Minecraft's NBT tags, and converts them to plain objects for the rest of the library.

```ts
import { readAnonymousNbt, writeAnonymousNbt } from "@dripleaf/nbt"
```

Server data is untrusted, so decoding caps nesting depth and array lengths. A malformed tag throws instead of looping or allocating until the process dies.
