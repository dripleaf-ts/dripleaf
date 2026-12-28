#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT

for package in "$root"/packages/*; do
  (cd "$package" && bun pm pack --destination "$scratch" >/dev/null)
done

cd "$scratch"
printf '{"private":true}\n' > package.json
npm install --offline --ignore-scripts --no-audit --no-fund ./*.tgz
bun -e '
  import assert from "node:assert/strict"
  import { createBot, MicrosoftAuth } from "dripleaf"
  import { readAnonymousNbt } from "@dripleaf/nbt"
  import { PROTOCOL_VERSION } from "@dripleaf/protocol"

  const bot = createBot({ host: "localhost", username: "Smoke" })
  assert.equal(typeof MicrosoftAuth, "function")
  assert.equal(typeof readAnonymousNbt, "function")
  assert.equal(PROTOCOL_VERSION, 777)
  bot.quit()
'
