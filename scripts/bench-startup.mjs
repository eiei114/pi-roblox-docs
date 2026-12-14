#!/usr/bin/env node
/**
 * Startup and first-call benchmark for the Roblox docs load path.
 *
 * Usage:
 *   node --experimental-strip-types scripts/bench-startup.mjs [--json]
 *
 * Two windows are measured separately:
 *   moduleLoadMs  time to import extensions/roblox-docs.ts, i.e. every
 *                 module-scope side effect. Today that is resolveUserAgent()
 *                 reading package.json for the outbound User-Agent (DOT-4709);
 *                 the cache is not read here.
 *   firstLoadMs   time of the first loadData() against the local cache, driven
 *                 through the exported inspectCacheHealth() — the same read
 *                 path a first tool call takes. loadData() is lazy, so this
 *                 cost is not paid until the first call.
 *
 * Never touches the network: it only reads PI_ROBLOX_DOCS_CACHE_DIR or the OS
 * cache dir. Without a synced cache it reports "not synced" and exits 0.
 *
 * Timings depend on the machine, the filesystem and the cache contents, so
 * nothing here asserts a threshold; this is a dev tool, not a CI gate.
 *
 * Exit codes:
 *   0  benchmark printed (including the not-synced case)
 *   2  usage error, or the cache exists but cannot be read, is not a valid
 *      API dump, or fails to index
 */
import { readFile, stat } from "node:fs/promises";
import * as path from "node:path";

const DEFAULT_LANGUAGE = "en-us";

function usage() {
  console.error("Usage: node --experimental-strip-types scripts/bench-startup.mjs [--json]");
}

function elapsedMs(startNs) {
  return Number((Number(process.hrtime.bigint() - startNs) / 1e6).toFixed(1));
}

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Same guard coverage-report.mjs uses: an error payload such as
 * {"error":"download failed"} parses fine but indexes nothing, so it must not be
 * reported as a measured benchmark run.
 */
function isValidApiDump(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Array.isArray(value.Classes) &&
    Array.isArray(value.Enums)
  );
}

async function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  if (args.some((arg) => arg !== "--json")) {
    usage();
    process.exit(2);
  }

  const moduleStart = process.hrtime.bigint();
  const extension = await import("../extensions/roblox-docs.ts");
  const moduleLoadMs = elapsedMs(moduleStart);

  // Mirrors getCacheDir() and cachePaths() in extensions/roblox-docs.ts.
  const cacheDir = process.env.PI_ROBLOX_DOCS_CACHE_DIR || extension.defaultCacheDir();
  const apiDumpPath = path.join(cacheDir, "api-dump.json");
  const apiDocsName = `api-docs-${DEFAULT_LANGUAGE}.json`;
  const platform = process.platform;
  const cacheFiles = [
    { path: apiDumpPath, name: "api-dump.json" },
    { path: path.join(cacheDir, apiDocsName), name: apiDocsName },
  ];

  const present = await Promise.all(cacheFiles.map((file) => exists(file.path)));
  const missing = cacheFiles.filter((_file, index) => !present[index]).map((file) => file.name);

  if (missing.length > 0) {
    report({
      json,
      synced: false,
      moduleLoadMs,
      firstLoadMs: null,
      indexedCounts: null,
      cacheDir,
      platform,
      notSyncedReason: `missing ${missing.join(", ")}`,
    });
    return;
  }

  // First loadData() of this process: the cache files exist and nothing is
  // indexed yet. inspectCacheHealth() is the same read path a first tool call
  // takes (existence probes, then the lazy loadData()).
  const firstStart = process.hrtime.bigint();
  await extension.inspectCacheHealth(DEFAULT_LANGUAGE);
  const firstLoadMs = elapsedMs(firstStart);

  // Counted after the timed window, so it cannot skew firstLoadMs. Same dump
  // totals `npm run coverage:report` prints for the synced cache.
  const dump = JSON.parse(await readFile(apiDumpPath, "utf8"));
  if (!isValidApiDump(dump)) {
    console.error(`Invalid API dump at ${apiDumpPath}: expected an object with Classes and Enums arrays.`);
    console.error("Run roblox_sync first.");
    process.exit(2);
  }
  const summary = extension.summarizeApiDump(dump);

  report({
    json,
    synced: true,
    moduleLoadMs,
    firstLoadMs,
    indexedCounts: {
      classes: summary.classes,
      totalMembers: summary.totalMembers,
      enums: summary.enums,
      enumItems: summary.enumItems,
    },
    cacheDir,
    platform,
  });
}

function report(result) {
  if (result.json) {
    console.log(JSON.stringify({
      moduleLoadMs: result.moduleLoadMs,
      firstLoadMs: result.firstLoadMs,
      indexedCounts: result.indexedCounts,
      cacheDir: result.cacheDir,
      platform: result.platform,
      synced: result.synced,
    }, null, 2));
    return;
  }

  const counts = result.indexedCounts;
  const lines = result.synced
    ? [
      `module load: ${result.moduleLoadMs} ms (extensions/roblox-docs.ts; package.json read for the User-Agent, no cache read)`,
      `first loadData(): ${result.firstLoadMs} ms (warm cache indexed ${counts.classes} classes / ${counts.totalMembers} members / ${counts.enums} enums)`,
    ]
    : [
      `not synced (${result.notSyncedReason}) — first loadData() not measured and no network fetch attempted`,
      `module load: ${result.moduleLoadMs} ms (extensions/roblox-docs.ts)`,
    ];
  lines.push(`cache: ${result.cacheDir} (${result.platform})`);
  console.log(lines.join("\n"));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
});
