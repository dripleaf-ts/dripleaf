# Vanilla Minecraft 26.3 wire fixtures

The hex in [vanilla-wire.test.ts](../../vanilla-wire.test.ts) is the unframed packet payload, without the packet ID. [FixtureGenerator.java](FixtureGenerator.java) encodes both packets with the official 26.3 server JAR's own `STREAM_CODEC`. The click fixture hashes vanilla item component patches through `HashedStack.create` and `HashOps.CRC32C_INSTANCE`. The generator binds an empty pickaxe prototype in the bootstrapped registry so the only patches are the explicitly assigned component values. It assigns one component per stack to keep the bytes independent of the hash map's iteration order.

Use Java 25 or later. From a scratch directory, download the same server JAR used for the repository's 26.3 smoke test, verify its SHA-1, and run the generator.

The integration smoke test downloads this pinned server JAR and verifies SHA-1 `33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c` before starting it; see `scripts/integration.sh`.

```bash
curl -fsSLo server.jar https://piston-data.mojang.com/v1/objects/33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c/server.jar
printf '%s  %s\n' 33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c server.jar | sha1sum -c
unzip -q server.jar 'META-INF/versions/*' 'META-INF/libraries/*'
classpath="META-INF/versions/26.3/server-26.3.jar:$(find META-INF/libraries -name '*.jar' | paste -sd:)"
java -cp "$classpath" /path/to/dripleaf/tests/fixtures/vanilla-26.3/FixtureGenerator.java
```
