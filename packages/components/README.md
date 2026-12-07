# @dripleaf/components

Item stacks and the data component system that replaced NBT on items in 1.20.5+.

```ts
import { readItemStack, writeItemStack, type ItemStack } from "@dripleaf/components"
```

Most bot code only touches `ItemStack`; the component codecs are here when you need to look inside a stack or hash one for a container click.
