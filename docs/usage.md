# Usage

## Recommended workflow

1. Install `pi-roblox-docs` and start Pi.
2. Run `/roblox:sync` or `roblox_sync` with `force=false` on first use.
3. Check `/roblox:health` or `roblox_health` if lookups fail or feel stale.
4. Use search and lookup tools for Roblox APIs and Luau globals.
5. Use `roblox_search_devforum` or `/roblox:devforum` when Creator Docs and local cache are not enough.

## Data sources

Public sources used by the extension:

- [`MaximumADHD/Roblox-Client-Tracker`](https://github.com/MaximumADHD/Roblox-Client-Tracker) for `API-Dump.json`, `api-docs/en-us.json`, and `version.txt`
- Roblox Creator Docs links in tool output for reference

## Luau globals vs Roblox classes

Use `roblox_get_luau_global` for **Luau built-ins** (`math`, `string`, `coroutine`, `print`, `pcall`) and **Roblox globals/libraries** (`task`, `typeof`, `game`, `workspace`).

Use `roblox_search`, `roblox_get_class`, `roblox_get_member`, `roblox_get_enum`, and `roblox_lookup_enum` for **Roblox instance APIs** — classes like `Part`, services like `TweenService`, and enums like `EasingStyle`. Use `roblox_lookup_enum` before `roblox_get_enum` when the enum name might be misspelled or incomplete. Datatypes such as `Vector3` and `CFrame` stay on the class/member path, not Luau global lookup.

### Known confusion boundaries

Case-insensitive matching means a capitalized query like `Script` finds the `script` **global** (a reference to the current script's `LuaSourceContainer`), not the `Script` **class** (an Instance type). When the result looks different from what you expected, try `roblox_search` or `roblox_get_class` instead.

| Query | What happens | Right tool |
|---|---|---|
| `Script` | `roblox_get_luau_global` returns the `script` **global** (current script reference), not the `Script` **class** | `roblox_get_class({ className: "Script" })` |
| `Vector3` / `CFrame` / `Color3` | `roblox_get_luau_global` returns "not found" (datatypes are filtered out) | `roblox_search({ query: "Vector3" })` to find related API references, then `roblox_get_member` for member details |
| `Instance` | `roblox_get_luau_global` returns "not found" | `roblox_get_class({ className: "Instance" })` |

**Tip**: If `roblox_get_luau_global` returns an unexpected result or "not found", use `roblox_search({ query: "..." })` which searches classes, members, and enums in the local Roblox API index.

## Enum alias lookup

Use `roblox_lookup_enum` when the enum name is fuzzy, abbreviated, or misspelled. It returns an exact enum match when possible, otherwise bounded suggestions from the cached enum index, or an explicit no-match message.

**Tips for better results:**

- Prefer multi-word queries when you know part of the enum name (`humanoid state`, `render fidelity`, `easing style`).
- Very short or generic single-word queries (`type`, `state`, `mode`) may return several plausible enums; narrow the query or use `roblox_search` when you are exploring broadly.
- After `roblox_lookup_enum` identifies the exact enum name, call `roblox_get_enum` for the full value list.

## Cache

Sync (`roblox_sync` or `/roblox:sync`) and cache clearing use the same cache directory. A non-empty `PI_ROBLOX_DOCS_CACHE_DIR` in Pi's environment takes precedence over the OS defaults below. It is the cache directory itself; the extension does not append `pi-roblox-docs` to it. An override that resolves anywhere other than the OS default is treated as an **external** directory when clearing; see Clearing cache below.

- Windows: `%LOCALAPPDATA%/pi-roblox-docs`, or `~/AppData/Local/pi-roblox-docs` if `LOCALAPPDATA` is unset
- macOS: `~/Library/Caches/pi-roblox-docs`
- Linux: `$XDG_CACHE_HOME/pi-roblox-docs`, or `~/.cache/pi-roblox-docs` if `XDG_CACHE_HOME` is unset

Here `~` denotes your home directory. By default, cache files are stored outside your project or Obsidian vault.

`roblox_health` and `/roblox:health` report cache freshness using a **7-day stale threshold** based on `metadata.json` `lastSync`. Fresh caches stay compact; stale or missing caches include a short recommendation to run `roblox_sync`. A stale cache reports its age as a lower bound, e.g. `stale (last sync at least 7 days ago)`, because the age is floored to whole days.

DevForum search results are cached for 1 hour in `devforum-cache.json` and are deleted by `roblox_clear_cache` and `/roblox:clear-cache`.

If the upstream `version.txt` check fails during `roblox_sync` (offline, proxy, or GitHub raw outage) and a complete cache (`api-dump.json` plus `api-docs-en-us.json`) already exists, sync reuses the cached docs and reports a warning naming the cache `lastSync` instead of failing. The cache files and `metadata.json` are left untouched in this path; a missing cache, `force=true`, or an aborted signal still fails as before.

### Clearing cache

Use `roblox_clear_cache` or `/roblox:clear-cache` when local sync or index data looks corrupted, you suspect stale files after manual edits, or you want a clean re-download. What gets deleted depends on where the resolved cache directory comes from:

- **OS default directory** (no `PI_ROBLOX_DOCS_CACHE_DIR`, or an override that resolves to the same path): the entire directory and all its contents, as before. The package creates and owns it.
- **External `PI_ROBLOX_DOCS_CACHE_DIR`**: only the package-owned cache files — `api-dump.json`, `api-docs-<language>.json`, `devforum-cache.json`, `metadata.json`. The directory itself and every other file in it are left in place, and the result message says so.

`/roblox:clear-cache` asks for confirmation when a dialog-capable UI is available and shows the resolved cache path in that prompt. On a headless host (`ctx.hasUI === false`, for example Pi in `print` or `json` mode, or CI) it runs without asking and names the deleted paths in the result message instead, so the command never waits for an answer nobody can give.

**Set `PI_ROBLOX_DOCS_CACHE_DIR` only to a directory dedicated to this package's cache.** Never point it at a project directory, an Obsidian vault, or a shared cache directory. Clearing an external directory only removes the four known cache files listed above, but the package still writes and reads them there, so check the resolved path before syncing.

After clearing, run `roblox_sync` before `roblox_search` and other API lookup tools work again. `roblox_health` reports missing cache files and `INDEX: not built (run roblox_sync first)` until you sync.

You usually do **not** need to clear cache for routine Roblox API version updates; `roblox_sync` skips the download when versions already match unless you pass `force=true`.

## Coverage report

`scripts/coverage-report.mjs` (dev-only, not shipped in the npm package) prints how many classes, members (by kind: Property, Function, Event, Callback), deprecated members and enums / enum items an `API-Dump.json` exposes, and compares the raw dump against what the extension actually indexes into its search data. A mismatch exits non-zero, so an upstream schema change that silently drops entries from `buildLoadedData()` is caught without reading code.

```sh
# Uses the synced cache file (PI_ROBLOX_DOCS_CACHE_DIR or the OS cache dir):
npm run coverage:report

# Or pass an explicit dump path (used by the tests with a fixture):
node scripts/coverage-report.mjs tests/fixtures/api-dump-sample.json

# Machine-readable output:
node scripts/coverage-report.mjs tests/fixtures/api-dump-sample.json --json
```

The script never fetches over the network; run `roblox_sync` first if you want it to inspect the live cache. Exit codes: `0` totals match, `1` dump and indexed totals differ, `2` usage or file error.

## Architecture

For contributors: [architecture.md](architecture.md) describes the cache, data,
search and tool layer boundaries — which module owns cache invalidation,
ranking, and output truncation — so a fix lands in the right layer.

## Troubleshooting

| Symptom | Likely cause | What to do |
|---|---|---|
| Search tools return no results | Cache not built yet | Run `/roblox:sync` or `roblox_sync` |
| Health reports stale cache | Last sync older than 7 days | Run `roblox_sync` |
| Enum lookup misses | Fuzzy or misspelled name | Try `roblox_lookup_enum` before `roblox_get_enum` |
| Corrupted or partial cache files | Interrupted sync or manual edits | Run `/roblox:clear-cache`, then sync again |
| DevForum results feel old | 1-hour DevForum cache | Wait, clear cache, or search again later |
