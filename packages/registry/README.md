# @dripleaf/registry

26.3 registry data: block and item ids, entity types, component ids, shapes and block properties.

Lookups are indexed object registries: `Items.byName["stone"]`, `Items.byId[1]`, `Blocks.byName["chest"]`, `Blocks.byStateId[stateId]`, `BlockStates.byId[stateId]` (with `.name`, `.properties`, `.collisionBoxes`, `.outlineBoxes`; unknown state ids return `undefined`). Item names accept an optional `minecraft:` prefix. `EntityTypes`, `Biomes`, `Attributes`, `MobEffects`, `Menus`, `Particles` and `ComponentTypes` follow the same `{ all, byId, byName, length }` shape, and metadata layouts are available through `MetadataLayouts.byId[id]`, `MetadataLayouts.byName[name]`, with `MetadataLayouts.base` as fallback.
