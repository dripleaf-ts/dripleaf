# Releasing Dripleaf

Dripleaf ships as nine Bun packages. Publish from a clean checkout of the release commit, using an npm account that can publish `dripleaf` and packages in the `@dripleaf` scope. Check the account with `npm whoami --registry https://registry.npmjs.org`.

Before publishing, run:

```sh
bun install --frozen-lockfile
bun run check
bash scripts/package-smoke.sh
bash scripts/integration.sh
```

Pack with Bun so `workspace:*` dependencies become release versions. Publish those tarballs in dependency order, with the bot package last. For the initial `0.0.1` release:

```sh
set -e
artifacts=$(mktemp -d)
staging=$(mktemp -d)
git archive HEAD LICENSE package.json packages | tar -xf - -C "$staging"
for package in auth chat codec registry nbt components protocol client bot; do
  cp "$staging/LICENSE" "$staging/packages/$package/LICENSE"
  (cd "$staging/packages/$package" && bun pm pack --destination "$artifacts")
done

for package in auth chat codec registry nbt components protocol client; do
  npm publish "$artifacts/dripleaf-$package-0.0.1.tgz" --access public --registry https://registry.npmjs.org
done
npm publish "$artifacts/dripleaf-0.0.1.tgz" --access public --registry https://registry.npmjs.org
```

If publishing stops partway through, check which exact versions are already on npm before resuming. npm does not let you replace a published version.

Verify the public install in a fresh directory, without adding the scoped dependencies manually:

```sh
cd "$(mktemp -d)"
bun add dripleaf@0.0.1
bun -e 'import { createBot, MicrosoftAuth } from "dripleaf"; if (typeof MicrosoftAuth !== "function") throw new Error("missing auth export"); createBot({ host: "localhost", username: "Smoke" }).quit()'
```

After that passes, tag the release commit `v0.0.1` and create the corresponding GitHub release.
