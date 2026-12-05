import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import registerRobloxDocsExtension, { buildLoadedData, clearRobloxCache, search } from "../extensions/roblox-docs.ts";

// Query -> expected-top-hit corpus for ROADMAP Phase 2.4. It drives the real
// search path (buildLoadedData -> search) over a small fixture dump so a
// ranking change is measured against representative Roblox queries instead of
// judged by hand. Each case names a plausible competitor that could wrongly
// outrank the expected hit.
const corpusDump = JSON.parse(
  await readFile(new URL("./fixtures/search-corpus-api-dump.json", import.meta.url), "utf8"),
);
const corpusDocs = JSON.parse(
  await readFile(new URL("./fixtures/search-corpus-api-docs.json", import.meta.url), "utf8"),
);
const corpusData = buildLoadedData(corpusDump, corpusDocs, {
  version: "corpus",
  apiDumpVersion: corpusDump.Version,
  language: "en-us",
});

const CORPUS_LIMIT = 5;

const CORPUS = [
  {
    query: "TweenService",
    top: { type: "class", name: "TweenService" },
    absentFromTop: { within: 3, hits: ["TweenBase", "TweenInfo", "TweenInfo.EasingStyle"] },
    why: "an exact class name outranks its own members and the Tween* lookalikes",
  },
  {
    query: "Part",
    top: { type: "class", name: "Part" },
    absentFromTop: { within: 3, hits: ["BasePart", "BasePart.Anchored"] },
    why: "an exact class name outranks BasePart, which only contains it as a substring",
  },
  {
    // roblox_search has no fuzzy class matching: a misspelling scores 0 and is
    // filtered out, so the user gets the documented no-results message instead
    // of a wrong class.
    query: "TweenServce",
    top: null,
    absentFromTop: { within: CORPUS_LIMIT, hits: ["TweenService", "TweenBase", "TweenInfo"] },
    why: "a misspelled class name must not return a near-miss class as a hit",
  },
  {
    query: "Humanoid health",
    top: { type: "member", className: "Humanoid", name: "Health" },
    absentFromTop: { within: 3, hits: ["Humanoid", "Humanoid.TakeDamage"] },
    why: "a two-word member query resolves to the member, not the owning class",
  },
  {
    // search indexes each member on its declaring class only, so "Part
    // Anchored" resolves to BasePart.Anchored, which Part inherits.
    query: "Part Anchored",
    top: { type: "member", className: "BasePart", name: "Anchored" },
    absentFromTop: { within: 3, hits: ["Part.Shape", "Part.BreakJoints", "BasePart.CanCollide"] },
    why: "a member query outranks the classes and the sibling members",
  },
  {
    query: "HumanoidStateType",
    top: { type: "enum", name: "HumanoidStateType" },
    absentFromTop: { within: CORPUS_LIMIT, hits: ["Humanoid", "Humanoid.GetState"] },
    why: "an exact enum name outranks the class and member that mention it",
  },
  {
    // scoreSearchItem boosts classes (+8) but not enums, so the exact-name
    // member TweenInfo.EasingStyle ties with the enum at the same score and
    // wins on index order (classes and members are indexed before enums).
    // Desired behaviour is the enum, matching the documented "What enum values
    // does EasingStyle have?" intent; reported, not fixed here.
    query: "EasingStyle",
    top: { type: "enum", name: "EasingStyle" },
    todo: "documented-expected: the EasingStyle enum should outrank the exactly named TweenInfo.EasingStyle property",
    why: "an exact enum name should outrank a same-named member",
  },
  {
    query: "Velocity",
    top: { type: "member", className: "BasePart", name: "Velocity" },
    topTags: ["Deprecated"],
    why: "an exact deprecated member keeps the top hit and keeps its marker; AssemblyLinearVelocity follows it",
  },
  {
    // DOT-4158: scoreSearchItem's class boost must not leak unmatched classes
    // into results, so a single-member query returns only that member.
    query: "BreakJoints",
    top: { type: "member", className: "Part", name: "BreakJoints" },
    absentFromTop: { within: CORPUS_LIMIT, hits: ["BasePart", "Part", "Humanoid", "TweenBase", "TweenService", "TweenInfo"] },
    why: "no class may appear when only one member matches the query",
  },
];

function hitName(hit) {
  return hit.className ? `${hit.className}.${hit.name}` : hit.name;
}

function hitLabel(hit) {
  return hit ? `${hit.type} ${hitName(hit)}` : "no results";
}

function rankedList(results) {
  if (results.length === 0) return "  (no results)";
  return results
    .map((item, index) => `  ${index + 1}. ${hitLabel(item)} (score ${item.score}, tags ${JSON.stringify(item.tags)})`)
    .join("\n");
}

function corpusContext(testCase, results) {
  return [
    "",
    `query: "${testCase.query}"`,
    `expected top hit: ${hitLabel(testCase.top)}`,
    `actual top hit: ${hitLabel(results[0])}`,
    `expected because: ${testCase.why}`,
    `top ${CORPUS_LIMIT} over tests/fixtures/search-corpus-api-dump.json:`,
    rankedList(results),
    "",
  ].join("\n");
}

for (const testCase of CORPUS) {
  test(`search corpus ranks "${testCase.query}" first as ${hitLabel(testCase.top)}`, { todo: testCase.todo }, () => {
    const results = search(corpusData, testCase.query, CORPUS_LIMIT);
    const context = corpusContext(testCase, results);

    if (testCase.top === null) {
      assert.equal(results.length, 0, context);
    } else {
      assert.equal(hitLabel(results[0]), hitLabel(testCase.top), context);
    }

    for (const tag of testCase.topTags ?? []) {
      assert.ok(results[0]?.tags.includes(tag), `${context}expected the top hit to keep its ${tag} tag`);
    }

    const topWindow = results.slice(0, testCase.absentFromTop?.within ?? 0);
    for (const hit of testCase.absentFromTop?.hits ?? []) {
      const found = topWindow.find((item) => hitName(item) === hit);
      assert.equal(found, undefined, `${context}"${hit}" must stay out of the top ${testCase.absentFromTop.within}`);
    }
  });
}

function createMockPi() {
  const tools = new Map();
  return {
    tools,
    pi: {
      on() {},
      registerTool(def) {
        tools.set(def.name, def);
      },
      registerCommand() {},
    },
  };
}

// Runs roblox_search against the corpus fixtures through the real cache path so
// the formatted output a user sees is asserted, not only the ranked items.
async function runSearchTool(query, limit) {
  const cacheDir = join(tmpdir(), `pi-roblox-docs-search-corpus-${process.pid}-${Math.random().toString(36).slice(2)}`);
  const originalCacheDir = process.env.PI_ROBLOX_DOCS_CACHE_DIR;
  process.env.PI_ROBLOX_DOCS_CACHE_DIR = cacheDir;
  try {
    await clearRobloxCache();
    await mkdir(cacheDir, { recursive: true });
    await copyFile(new URL("./fixtures/search-corpus-api-dump.json", import.meta.url), join(cacheDir, "api-dump.json"));
    await copyFile(new URL("./fixtures/search-corpus-api-docs.json", import.meta.url), join(cacheDir, "api-docs-en-us.json"));

    const { tools, pi } = createMockPi();
    registerRobloxDocsExtension(pi);
    const result = await tools.get("roblox_search").execute("test-call", { query, limit });
    return { text: result.content?.[0]?.text ?? "", details: result.details };
  } finally {
    await clearRobloxCache();
    await rm(cacheDir, { recursive: true, force: true });
    if (originalCacheDir === undefined) {
      delete process.env.PI_ROBLOX_DOCS_CACHE_DIR;
    } else {
      process.env.PI_ROBLOX_DOCS_CACHE_DIR = originalCacheDir;
    }
  }
}

test("roblox_search output keeps the Deprecated marker on the ranked top hit", async () => {
  const { text, details } = await runSearchTool("Velocity", CORPUS_LIMIT);

  assert.equal(details.query, "Velocity");
  assert.equal(details.count, 2);
  assert.deepEqual(
    details.results.map((item) => [item.type, item.className, item.name, item.tags]),
    [
      ["member", "BasePart", "Velocity", ["Deprecated"]],
      ["member", "BasePart", "AssemblyLinearVelocity", []],
    ],
  );

  const lines = text.split("\n");
  assert.equal(lines[0], 'Search results for "Velocity" (2 shown):');
  assert.equal(lines[2].trim(), "1. [M] BasePart.Velocity [Deprecated]");
  assert.match(lines[3], /^ {4}Deprecated in favour of AssemblyLinearVelocity\./);
  assert.equal(lines[4].trim(), 'Next: roblox_get_member({ className: "BasePart", memberName: "Velocity" })');
  assert.equal(lines[5].trim(), "2. [M] BasePart.AssemblyLinearVelocity");
});

test("roblox_search reports the documented miss message for a misspelled class name", async () => {
  const { text, details } = await runSearchTool("TweenServce", CORPUS_LIMIT);

  assert.equal(details.query, "TweenServce");
  assert.equal(details.count, 0);
  assert.deepEqual(details.results, []);
  assert.equal(text, 'No Roblox API results for "TweenServce". Try another query or run roblox_sync if the cache is stale.');
});
