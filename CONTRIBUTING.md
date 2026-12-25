# Contributing

## Setup

```bash
bun install
bun run check
```

`bun run check` is what CI runs: typecheck, lint, unused-file check, formatting and tests. Use `bun run test:coverage` if you want the coverage report. Use `bun run format` and `bun run lint:fix` to fix style issues.

Run `./scripts/integration.sh` with Java 25+, Bun, curl, sha1sum, and Python 3 installed. It downloads and checksum-verifies the pinned vanilla 26.3 server, starts it locally, waits for readiness, runs the real-server login/inventory/dimension/reconnect smoke test, and cleans up the server. CI runs the same smoke test on pull requests that change packages or the integration setup.

## Pull requests

- Keep one concern per PR.
- Add a test for behavior changes. Packet changes need a golden vector (see `tests/golden.test.ts`).
- Update the registry tables in `packages/registry/src/` directly when block ranges, items or entity data change; packet classes register themselves via their direction barrel.
- Public API changes need a README or `docs/` update.

## Commit style

Conventional-ish, plain English:

```
fix(client): keep keep-alives alive through transfers
```

## License

By contributing you agree your changes are licensed under the MIT license in `LICENSE`.
