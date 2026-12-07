# @dripleaf/codec

The tiny layer everything else sits on: a `Reader`/`Writer` over a byte buffer, `Vec3`, protocol errors and helpers for length-prefixed arrays.

```ts
import { Reader, Writer } from "@dripleaf/codec"
```

It has no idea what a packet is. If you're writing a bot you probably want `dripleaf` instead; reach for this when you're touching wire code or tests.
