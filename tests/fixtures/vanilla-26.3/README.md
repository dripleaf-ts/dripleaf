# Vanilla Minecraft 26.3 wire fixtures

Run the automated parity audit from the repository root:

```bash
MC_PORT=25649 PACKET_PARITY_REQUIRE_ALL=1 PACKET_PARITY_REPORT=/tmp/dripleaf-packet-parity.json \
  bash scripts/integration.sh --packet-parity
```

This compares every packet registration against the pinned server's generated packet report, then runs status and integration traffic through a local proxy. The proxy checks reader consumption and byte-exact re-encoding without changing the bytes sent to either endpoint. The JSON report lists every observed and unobserved type. `PACKET_PARITY_REQUIRE_ALL=1` fails if any reported type was not observed; omit it to check only registration and observed traffic. Byte differences can include equivalent encodings and need investigation before being classified as semantic bugs. The live run is offline-mode; encrypted login and packet variants outside the exercised scenario need separate coverage.

The hex in [vanilla-wire.test.ts](../../vanilla-wire.test.ts) is the unframed packet payload, without the packet ID. [FixtureGenerator.java](FixtureGenerator.java) uses the official 26.3 server JAR's `STREAM_CODEC` for the chat, server data, container snapshot, and container click fixtures. The click fixture hashes item component patches through `HashedStack.create` and `HashOps.CRC32C_INSTANCE`. The generator binds an empty pickaxe prototype so the only patches are the explicitly assigned components. One component per stack keeps the bytes independent of hash map iteration order.

Use Java 25 or later. From a scratch directory, download the same server JAR used for the repository's 26.3 smoke test, verify its SHA-1, and run the generator.

The integration smoke test downloads this pinned server JAR and verifies SHA-1 `33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c` before starting it; see `scripts/integration.sh`.

```bash
curl -fsSLo server.jar https://piston-data.mojang.com/v1/objects/33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c/server.jar
printf '%s  %s\n' 33680f5f2ac32864d6d7cf5e56a705fdb3e05f4c server.jar | sha1sum -c
unzip -q server.jar 'META-INF/versions/*' 'META-INF/libraries/*'
classpath="META-INF/versions/26.3/server-26.3.jar:$(find META-INF/libraries -name '*.jar' | paste -sd:)"
java -cp "$classpath" /path/to/dripleaf/tests/fixtures/vanilla-26.3/FixtureGenerator.java
```
