# Architecture: layer boundaries

This document describes the current design of `pi-roblox-docs`: four layers
(cache, data, search, tool), what each owns, and where the boundaries are.
It is a description of the code as it exists, not a refactor plan — where the
code does not match the intended boundary, the current behaviour is written
down with a note. See [usage.md](usage.md) for the user-facing contract and
[../ROADMAP.md](../ROADMAP.md) (Phase 2.3) for the goal behind this document.

Dependency direction: **tool → search → (nothing)** and **tool → data → cache**,
with the data layer allowed to call search-layer index builders and text helpers
at index-construction time. Nothing below the tool layer knows about
`pi.registerTool` / `pi.registerCommand`.

## Cache layer

**Owns:** where files live on disk and how freshness is judged. It never
downloads, ranks, or formats tool output.

- `extensions/roblox-docs.ts` — `getCacheDir()` resolves the OS-conventional
  cache directory (Windows `%LOCALAPPDATA%`, macOS `~/Library/Caches`, Linux
  `$XDG_CACHE_HOME`/`~/.cache`, each with a `pi-roblox-docs` subdirectory); a
  non-empty `PI_ROBLOX_DOCS_CACHE_DIR` takes precedence and is used as-is.
  `cachePaths()` names the files inside it: `api-dump.json`,
  `api-docs-<language>.json`, `metadata.json`, `devforum-cache.json`.
  `readMeta()` and `hasUsableCache()` read and validate `metadata.json`
  (`version`, `apiDumpVersion`, `language`, `lastSync`).
  `clearRobloxCache()` removes the whole directory when it resolves to
  `defaultCacheDir()`, and only those four known files (leaving the directory
  and anything else in it) when `isExternalCacheDir()` reports an override; it
  returns `deletedFiles` and `ownedFilesOnly` for `formatClearCacheMessage()`.
- `extensions/cache-freshness.ts` — `CACHE_STALE_THRESHOLD_MS` (7 days),
  `assessCacheFreshness()` (fresh / stale / never_synced from `lastSync` and
  cache-file presence), `formatCacheFreshnessLines()`, `formatSyncAge()`,
  `formatDuration()`. Pure functions: no I/O.
- DevForum caching also lives in `extensions/roblox-docs.ts`:
  `DEVFORUM_CACHE_TTL_MS` (1 hour), `readDevForumCache()`,
  `writeDevForumCache()`, `devForumCacheKey()`.

**Boundary rule:** the cache layer owns locations, metadata and TTLs only.
Version comparison and downloads belong to the data layer; freshness formatting
returns lines that the tool layer embeds, not final tool output.

> Note (current behaviour): the DevForum TTL cache is managed inside
> `searchDevForum()` in `roblox-docs.ts`, mixing cache, fetch and result shaping
> in one function, rather than living beside `cache-freshness.ts`.

## Data layer

**Owns:** getting the source data onto disk and turning it into in-memory
indexes. It never registers tools and never shapes tool output.

All in `extensions/roblox-docs.ts`:

- `syncRobloxData()` — fetches `version.txt`, `API-Dump.json` and
  `api-docs/<language>.json` from `SOURCES` via `fetchText()` (retrying fetch
  with the package `USER_AGENT`); compares remote vs cached version and skips
  the download when they match unless `force=true`; on an unreachable
  `version.txt` with a complete usable cache it reuses the cache and returns a
  warning naming `lastSync` (`skipped: true`). Writes cache files and
  `metadata.json` only after both payloads parse.
- `loadData()` — lazily reads the cached JSON on first use and memoizes the
  result in the module-level `loadedData`; returns `undefined` when cache files
  are missing. Cleared by sync and `clearRobloxCache()`.
- `buildLoadedData()` — constructs `classMap`, `enumMap`, `inheritanceMap`
  (via `buildInheritance()`), `docsMap`, the flat `searchItems` array, and the
  Luau-globals and enum-lookup indexes.
- `buildDocsMap()` — joins `@roblox/globaltype/` documentation entries from
  `api-docs` into per-class/per-member doc lookups.

**Boundary rule:** the data layer is the only layer that fetches from the
network or writes cache files. Search and tool code consume `LoadedData`;
they never re-read or re-fetch the sources themselves.

> Note (current behaviour): `buildLoadedData()` calls search-layer helpers
> (`splitTokens`, `buildLuauGlobalsIndex`, `buildEnumLookupIndex`) and the
> `firstSentence()` text helper to precompute search tokens and short
> descriptions at index time — data depends on search helpers, never the
> reverse.

## Search layer

**Owns:** ranking and matching over already-loaded data. It never fetches,
never reads the cache from disk, and never registers tools.

- `extensions/roblox-docs.ts` — `buildSearchQueryContext()` and
  `scoreSearchItem()` (exact/prefix/substring and token scoring, class boost,
  deprecated penalty); `search()` scores, sorts, dedupes and limits
  `data.searchItems`.
- `extensions/enum-aliases.ts` — `buildEnumLookupIndex()`, `lookupEnum()`
  (exact/normalized match), `scoreEnumMatch()` (word prefix/contains, token and
  bounded-Levenshtein near matches), `suggestEnums()` (scored, thresholded
  suggestions).
- `extensions/luau-globals.ts` — `buildLuauGlobalsIndex()`,
  `lookupLuauGlobal()` (case-insensitive exact match), `suggestLuauGlobals()`
  (prefix/substring ranking over global names).
- `extensions/text-utils.ts` — `splitTokens()` (camelCase-aware token
  splitting) shared by the indexers and scorers.

**Boundary rule:** the search layer never fetches and never touches the
filesystem; every function takes indexes or `LoadedData` plus a query and
returns matches or scores.

> Note (current behaviour): `enum-aliases.ts` and `luau-globals.ts` also export
> `format*` helpers (`formatEnumValues`, `formatEnumLookupResult`,
> `formatEnumSuggestions`, `formatEnumLookupMiss`, `formatLuauGlobal`,
> `formatLuauGlobalMiss`) that shape output text; they return untruncated
> strings and the tool layer applies the truncation guard.

## Tool layer

**Owns:** the Pi-facing surface — tool/command registration, argument
clamping, output shaping and the truncation guard. It should reach the cache
only through the data layer.

- `extensions/roblox-docs.ts` — the default export registers all tools via
  `pi.registerTool` (`roblox_sync`, `roblox_clear_cache`, `roblox_health`,
  `roblox_search`, `roblox_search_devforum`, `roblox_get_class`,
  `roblox_get_member`, `roblox_lookup_enum`, `roblox_get_enum`,
  `roblox_get_luau_global`) and commands via `pi.registerCommand`
  (`roblox:sync`, `roblox:health`, `roblox:devforum`, `roblox:clear-cache`).
  Handlers clamp arguments with `clampLimit()`, call `loadData()` /
  `syncRobloxData()` / `searchDevForum()`, shape text with
  `formatSearchResults()`, `formatClass()`, `formatMember()`,
  `formatDevForumResults()` and the enum/Luau `format*` helpers, wrap results
  with `toolText()`, and return the shared `notSyncedMessage()` when the cache
  is missing. The `/roblox:clear-cache` handler guards its confirmation with
  `!ctx.hasUI ||`, so a headless host clears the cache instead of waiting on a
  dialog nobody can answer.
- `extensions/text-utils.ts` — `clampLimit()`, `firstSentence()` and
  `truncateOutput()` with `MAX_OUTPUT_CHARS` (45,000): the truncation guard
  that long-form output passes through before it reaches Pi.

**Boundary rule:** the tool layer never fetches sources or writes cache files
itself, and long-form formatter output always passes through
`truncateOutput()` (`formatClass`, `formatMember`, `formatDevForumResults`,
and the enum/Luau/enum-lookup paths).

> Note (current behaviour): `roblox_health`, `/roblox:health` and the
> `session_start` status check read the cache directly (`cachePaths()`,
> `exists()`, `readMeta()`) instead of going through the data layer.

> Note (current behaviour): `roblox_search` output (`formatSearchResults()`)
> and the short not-found/miss messages do not pass through `truncateOutput()`;
> their size is bounded instead by `clampLimit()` on result counts and
> `firstSentence()` on descriptions.
