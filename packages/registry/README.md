# @dripleaf/registry

26.3 registry data: block and item ids, entity types, component ids, shapes and block properties.

Lookups are object registries: `Items.byName("stone")`, `Items.byId(1)`, `Blocks.byName("chest")`, `Blocks.byStateId(stateId)`, `BlockStates.byId(stateId)` (with `.name`, `.properties`, `.property(key)`, `.collisionBoxes`, `.outlineBoxes`). `EntityTypes`, `Biomes`, `Attributes`, `MobEffects`, `Menus`, `Particles` and `ComponentTypes` follow the same `{ all, byId, byName, length }` shape, and `MetadataLayouts.layout(type)` gives an entity's metadata layout.
