# Changelog

## [0.5.16] - 2026-12-29

### Changed

- Update the pinned development Pi SDK modules (`@earendil-works/pi-agent-core`, `pi-ai`, `pi-coding-agent`, `pi-tui`) from 1.8.0 to 1.10.0 and refresh `docs/verification/pi-sdk-smoke.json` from a real 1.10.0 host on macOS (`darwin`): command inventory, `setStatus`, handled feature/warning responses, reload cleanup, and the native shell version/exit/stderr checks all pass unchanged, with no observed behavior difference from 1.8.0 (Dependabot PR #77).

## [0.5.15] - 2026-12-22

### Changed

- Dependabot: chore(deps-dev): bump the npm-dependencies group across 1 directory with 3 updates (#80).

## [0.5.14] - Unreleased

### Changed

- Add `scripts/bench-startup.mjs` (`npm run bench:startup`), a dev-only cold-start benchmark that measures the two windows of the load path separately: `moduleLoadMs` for importing `extensions/roblox-docs.ts` (module-scope side effects only — today the `package.json` read for the User-Agent, no cache read) and `firstLoadMs` for the first lazy `loadData()` against a warm cache, driven through the exported `inspectCacheHealth()`. `--json` prints one object with `moduleLoadMs`, `firstLoadMs`, `indexedCounts`, `cacheDir`, `platform` and `synced`; with no synced cache it reports `not synced`, performs no network fetch and exits 0. Nothing asserts a threshold, so the timings are informational and not a CI gate. ROADMAP Phase 2.2 is recorded as ⚠️ partial: registration-time I/O removal is left to a separate issue because `resolveUserAgent()` reading `package.json` is DOT-4709 shipped behavior. The packaged file list is unchanged — `scripts/` is not published (DOT-5257).

## [0.5.13] - Unreleased

### Fixed

- `/roblox:clear-cache` no longer stalls on a host without a dialog-capable UI. The handler guards its confirmation with `!ctx.hasUI ||`, the same shape pi-retention uses, so headless Pi (`print`/`json` mode, CI, agents) clears the cache and reports the deleted paths instead of waiting for an answer that never arrives. The interactive prompt wording and the decline/cancel path are unchanged (DOT-5256).
- `clearRobloxCache()` deletes only package-owned files when `PI_ROBLOX_DOCS_CACHE_DIR` resolves outside the default OS cache location: `api-dump.json`, `api-docs-<language>.json`, `devforum-cache.json` and `metadata.json` are removed with `rm({ force: true })`, while the directory itself and any other file in it stay. The default OS cache directory (`defaultCacheDir()`) is still removed wholesale. The result now carries `deletedFiles` and `ownedFilesOnly`, which `formatClearCacheMessage()` prints, so a misconfigured override can no longer recursively delete an arbitrary directory (DOT-5256).

## [0.5.12] - Unreleased

### Changed

- Update the pinned development Pi SDK modules (`@earendil-works/pi-agent-core`, `pi-ai`, `pi-coding-agent`, `pi-tui`) from 1.7.0 to 1.8.0 and refresh `docs/verification/pi-sdk-smoke.json` from a real 1.8.0 host: command inventory, `setStatus`, handled feature/warning responses, reload cleanup, and the native shell version/exit/stderr checks all pass unchanged, with no observed behavior difference from 1.7.0 (DOT-5022, Dependabot PR #72).

## [0.5.11] - Unreleased

### Fixed

- `roblox_get_enum` now builds its miss suggestions from the enum lookup index (`suggestEnums`), the same alias/near-miss path `roblox_lookup_enum` uses, so a mistyped or abbreviated name such as `Materail` suggests `Material` instead of returning no suggestion. The exact-name path and the `Enum "<enumName>" not found. Did you mean: ...?` message shape are unchanged (DOT-4995).

## [0.5.10] - Unreleased

### Fixed

- `roblox_get_member` now reports an unknown class as `Class "<className>" not found.` with similar class-name suggestions, matching `roblox_get_class`, instead of the misleading `Member "<memberName>" not found in <className>.` that implied the class exists. The unknown-member-on-known-class message and its similar-member suggestions are unchanged (DOT-4994).

## [0.5.9] - Unreleased

### Documentation

- Refresh the README Release section and `docs/release.md` to match the actual manual-dispatch release flow: merging to `main` does not publish, version bumps happen in PRs, Auto Release runs only via `workflow_dispatch` on `main`, and Publish runs on `v*.*.*` tag pushes, published releases, or manual dispatch with an optional `ref`. Trusted Publishing / no-`NPM_TOKEN` guidance is unchanged (DOT-4993).

## [0.5.8] - Unreleased

### Documentation

- Add `docs/architecture.md` describing the cache, data, search and tool layer boundaries (responsibilities, implementing files, boundary rules, and one-line notes where current behaviour deviates), linked from `docs/usage.md` and `README.md`; ROADMAP Phase 2.3 marked done (DOT-4865).

## [0.5.7] - Unreleased

### Fixed

- The outbound `User-Agent` sent to `raw.githubusercontent.com` and DevForum is now derived from `package.json` at module load (`pi-roblox-docs/<version>`) instead of the hardcoded `pi-roblox-docs/0.3.0`. The version is validated against a strict semver pattern; a readable manifest with a missing or invalid version fails at startup, and only an unreadable manifest falls back to the documented `pi-roblox-docs/0.0.0` constant (DOT-4709).

## [0.5.6] - Unreleased

### Fixed

- `roblox_health` now reports a stale cache's age as a lower bound, e.g. `stale (last sync at least 7 days ago)`, so the floored day count no longer reads as an exact age at the 7-day stale threshold. Fresh and never-synced lines are unchanged (DOT-4710).

## [0.5.5] - Unreleased

### Fixed

- `docs/verification/pi-sdk-smoke.json` (shipped in the npm tarball) now records the SDK wave `package.json` `devDependencies` actually pins instead of the stale 1.5.0 one, and `tests/pi-sdk-smoke-contract.test.mjs` fails when the curated report drifts from the pinned `sdk_versions`/`verification_contract` (DOT-4824).

## [0.5.4] - Unreleased

### Fixed

- `firstSentence` now cuts search-result descriptions at the last sentence terminator that fits the budget, falling back to a word boundary instead of truncating mid-word (DOT-4708).

## [0.5.3] - Unreleased

### Fixed

- `roblox_get_member` shows `Inherited by` only for a subclass and uses its canonical name regardless of input casing (DOT-4262).

## [0.5.2] - Unreleased

### Documentation

- Clarify which cache directory Roblox docs sync and clear-cache use, including override precedence and safe override locations (DOT-4159).

## [0.5.1] - Unreleased

### Fixed

- `roblox_search` no longer returns unrelated classes when they do not match the query (DOT-4158).

## [0.5.0] - 2026-11-19

### Added

- `roblox_sync` now reuses the existing cache when the upstream `version.txt` check fails (offline, proxy, or GitHub raw outage) and a complete local cache exists. It returns the cached meta with `skipped: true` plus a warning naming the cache `lastSync`; the cache files and `metadata.json` are left untouched. A missing cache, `force=true`, or an aborted signal still fails as before (DOT-3722).

## [0.4.0] - 2026-11-18

### Added

- Add `scripts/coverage-report.mjs` (`npm run coverage:report`), a dev-only report that prints API-Dump class, member (Property/Function/Event/Callback), deprecated and enum/enum-item totals for the raw dump vs. the data the extension indexes, exiting non-zero on mismatch (DOT-3723). Ships no new runtime dependency and is not part of the published tarball; usage documented in `docs/usage.md`.

## [0.3.22] - 2026-11-07

### Changed

- Pin the development Pi SDK modules to 1.5.0, align TypeBox with the SDK's 1.3.27 dependency, and verify the Roblox extension against the actual host (DOT-3351).

## [0.3.21] - 2026-11-02

### Changed

- Update the pinned development Pi SDK modules to 1.4.0 and refresh real-host behavior verification (DOT-2955).

## [0.3.20] - 2026-10-16

### Changed

- Pin the development Pi SDK to 1.2.0 and verify extension behavior, error handling, reload cleanup, and the native shell in CI (DOT-2439).

## [0.3.19] - 2026-10-12

### Changed

- Pin the development Pi SDK to 1.1.0 and verify the real extension host, feature/error paths, reload cleanup, and native shell in CI (DOT-2272).

## [0.3.18] - 2026-10-04

### Changed

- Document the forced DevForum refresh fallback: a forced call bypasses the cache, and a failed refresh can still return the stale cached result (DOT-2119).

## [0.3.17] - 2026-10-02

### Changed

- Document the `roblox_search_devforum` cache behavior and `force: true` refresh example (DOT-2101).

## [0.3.16] - 2026-09-30

### Changed

- Update `@earendil-works/pi-*` dependencies to `0.99.1`.

## [0.3.15] - 2026-09-28

### Fixed

- Clarify stale-cache forced sync and post-sync health verification in the examples (DOT-2030).

## [0.3.14] - 2026-09-22

### Changed

- Refresh the sync and health example so new users can check cache readiness before downloading or forcing a replacement (DOT-1934).

## [0.3.13] - 2026-09-09

### Changed

- Precompute Roblox search index name tokens once at cache build time and reuse per-query tokenization in `roblox_search`, avoiding repeated lowercase/split work across ~12k indexed items (DOT-1785).

## [0.3.12] - 2026-09-06

### Changed

- Extract shared text helpers (`firstSentence`, `splitTokens`, `truncateOutput`, `clampLimit`) into `extensions/text-utils.ts` and reuse `formatEnumValues` for `roblox_get_enum` output (DOT-1724).

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.11] - 2026-08-27

### Fixed

- Sync `ROADMAP.md` compliance checklist with completed Phase 1 guardrails (SHA-pinned workflows, README alignment test, npm pack manifest fixture) and add a smoke test to prevent checklist drift.
- Tighten the ROADMAP version smoke test so the package-version stamp must match the complete status line.

## [0.3.10] - 2026-08-04

### Changed

- Bump package version for the Discord release webhook verification.

## [0.3.9] - 2026-07-20

### Fixed

- Pin release workflow `actions/checkout` and `actions/setup-node` to the same commit SHAs as CI.

## [0.3.8] - 2026-07-04

### Changed

- Add Buy Me a Coffee sponsor button to README and native GitHub funding link via `.github/FUNDING.yml`.

## [0.3.7] - 2026-07-03

### Fixed

- Tighten `roblox_lookup_enum` suggestion ranking after dogfood: camelCase word-boundary matching, multi-word token boosts, stop-word filtering, and relative score cutoffs to reduce noisy cross-enum suggestions.
- Reject `mode`-style false prefixes inside longer words such as `ModelLevelOfDetail`.

### Changed

- Document enum lookup tips for multi-word queries and when to fall back to `roblox_search` for generic short queries.

## [0.3.6] - 2026-07-02

### Fixed

- Sort Luau global overload signatures for stable CLI output.
- Correct docs guidance for datatype vs class lookup paths (`Vector3`/`Instance`).

## [0.3.5] - 2026-07-02

### Fixed

- Display Luau global overload signatures, including `table.insert`, instead of returning empty output for overload-only entries.
- Document Luau global lookup confusion boundaries for case-insensitive `script`/`Script`, datatypes, and Roblox classes.

## [0.3.4] - 2026-07-01

### Fixed

- Corrected Roblox tool argument names in `docs/examples.md` (`className`, `memberName`, `enumName`).
- Aligned README Package contents table with the npm `files` list (`LICENSE` added, source-only `tests/` removed).

## [0.3.3] - 2026-07-01

### Changed

- Aligned README with the Pi OSS minimal-docs policy: required badges, entrypoint sections, and concise usage summary.
- Added purposeful supporting docs under `docs/` (`usage.md`, `examples.md`, `release.md`) and linked them from README.
- Packaged `docs/` in the npm tarball via `package.json` `files`.

## [0.3.2] - 2026-06-29

### Fixed

- Extended the helper-module audit across managed Pi OSS packages and fixed the remaining `enum-aliases` helper so Pi no longer treats it as an invalid extension candidate.
- Added the tracked `extensions/enum-aliases.js` default re-export so packaged installs can resolve `./enum-aliases.js` consistently.

## [0.3.1] - 2026-06-29

### Fixed

- Prevented Pi from rejecting helper modules in `extensions/` by giving `cache-freshness` and `luau-globals` no-op default extension factories.
- Added tracked `.js` helper entrypoints so runtime imports like `./cache-freshness.js` and `./luau-globals.js` resolve cleanly in packaged installs.

## [0.3.0] - 2026-06-29

### Added

- `roblox_lookup_enum` tool for resolving fuzzy enum names, aliases, and near-miss spellings from the local docs cache.
- `extensions/enum-aliases.ts` with deterministic enum suggestion scoring and explicit no-match messaging.
- `tests/enum-alias.test.mjs` covering exact match, alias/near-miss suggestions, and no-match behavior.
- README enum alias lookup examples and guidance on when to use `roblox_lookup_enum` vs `roblox_get_enum`.

## [0.2.0] - 2026-06-28

### Added

- `roblox_clear_cache` maintenance tool output now states that `roblox_sync` is required before search and API lookups work again.
- Exported cache helpers (`clearRobloxCache`, `formatClearCacheMessage`, `inspectCacheHealth`) for behavioral tests.
- `tests/clear-cache.test.mjs` covers clear-after-sync and clear-when-empty flows, including post-clear health state.
- README documents cache-clear use cases, package-owned boundaries, and when clearing is unnecessary.

### Changed

- `/roblox:clear-cache` confirmation flow uses the same sync-required guidance as the tool.

## [0.1.7] - 2026-06-28

### Added

- `roblox_health` and `/roblox:health` now report last sync age, cache freshness (`fresh` / `stale` / `not synced`), and a concise `roblox_sync` recommendation when the cache is stale or missing.
- `extensions/cache-freshness.ts` with a documented 7-day stale threshold and tests for fresh, stale, and never-synced states.
- README cache policy describing the stale threshold and how to respond to warnings.

## [0.1.6] - 2026-06-27

### Added

- `roblox_get_luau_global` tool for looking up documented Luau built-ins and Roblox globals/libraries (for example `math`, `task`, `typeof`) from the local docs cache.
- Luau globals adapter (`extensions/luau-globals.ts`) with bounded suggestion help for close misses.
- Tests covering exact Luau global lookup and missing-name suggestions.
- README guidance on when to use Luau global lookup vs class/member/enum lookup.

## [0.1.5] - 2026-06-24

### Added

- `ROADMAP.md` defining maintenance-first phased goals (Month 1–3), doc-access feature priorities, Roblox API coverage mapping, caching strategy, the `pi-extension-template` compliance checklist, and backlog integration.
- README now links to `ROADMAP.md` (intro + Release section).
- `ROADMAP.md` shipped in the npm tarball via `package.json` `files`.

## [0.1.4] - 2026-06-07

### Added

- `SECURITY.md` with vulnerability reporting instructions and supported-version policy.
- README Security and Release sections linking to `SECURITY.md` and `CHANGELOG.md`.
- Packaged `SECURITY.md` and `CHANGELOG.md` in the npm tarball via `package.json` `files`.

### Changed

- Seeded earlier release history (`0.1.0`, `0.1.1`) in Keep a Changelog format.

## [0.1.3] - 2026-06-06

### Fixed

- Aligned CI workflows with pi-extension-template pattern for reliable auto-release → publish handoff.
- `auto-release.yml`: removed `paths: [package.json]` filter and complex before/after diff logic; now uses simple "tag exists?" check like the template.
- `auto-release.yml`: downgraded `actions/checkout@v6` → `@v4` (v6 does not exist, caused workflow failure).
- `publish.yml`: downgraded `actions/checkout@v6` / `actions/setup-node@v6` → `@v4`; fixed concurrency key to include `inputs.ref`.
- `ci.yml`: added `version:check` step on PRs and full `npm run check` validation.
- Added `version:check` script to `package.json`.

## [0.1.2] - 2026-06-06

### Changed

- Added `version:check` PR guard support: package script + `scripts/check-version-bump.mjs`.
- Updated auto-release.yml to actions@v6 and publish.yml to setup-node@v6 for consistency.
- Bumped package version to 0.1.2 to trigger auto-release publish (0.1.2 CHANGELOG existed but package.json was 0.1.1).
- Added CI verification that publishable changes must bump `package.json` and update `CHANGELOG.md` in the same PR.

## [0.1.1] - 2026-05-29

### Added

- npm and GitHub install instructions in README.

## [0.1.0] - 2026-05-29

### Added

- Initial Pi native Roblox documentation extension with sync, search, and DevForum tools.

