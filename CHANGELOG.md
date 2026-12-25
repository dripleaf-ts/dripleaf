# Changelog

## Unreleased

- Breaking: registries are now objects (`Items`, `Blocks`, `BlockStates`, `EntityTypes`, `Biomes`, `Attributes`, `MobEffects`, `Menus`, `Particles`, `ComponentTypes`, `MetadataLayouts`) with `byId`/`byName`/`all` lookups instead of flat name arrays and lookup functions.

## 0.1.0

First usable release.

- Minecraft Java 26.3 / protocol 777: handshake, status, login, configuration and play.
- One class per packet, with typed codecs, generated registry data and golden-vector tests.
- Offline and Microsoft device-code auth, including chat signing.
- Client with events, plugins and the login/configuration flows (cookies, resource packs, transfers).
- Bot with world, entities, inventory, physics, containers, chat, commands and swarms.
- Bun workspace split into codec, nbt, chat, registry, components, protocol, auth, client and bot.
