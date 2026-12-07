import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { clearRobloxCache } from "../extensions/roblox-docs.ts";
import registerRobloxDocsExtension from "../extensions/roblox-docs.ts";

const cacheDependentTools = JSON.parse(
  await readFile(new URL("./fixtures/cache-dependent-tools.json", import.meta.url), "utf8"),
);

const toolParams = {
  roblox_search: { query: "Part" },
  roblox_get_class: { className: "Part" },
  roblox_get_member: { className: "Part", memberName: "Anchored" },
  roblox_lookup_enum: { query: "EasingStyle" },
  roblox_get_enum: { enumName: "EasingStyle" },
  roblox_get_luau_global: { name: "math" },
};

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

let originalCacheDir;
let testCacheDir;

test.beforeEach(async () => {
  originalCacheDir = process.env.PI_ROBLOX_DOCS_CACHE_DIR;
  testCacheDir = join(tmpdir(), `pi-roblox-docs-cache-tools-${process.pid}-${Math.random().toString(36).slice(2)}`);
  process.env.PI_ROBLOX_DOCS_CACHE_DIR = testCacheDir;
  await clearRobloxCache();
});

test.afterEach(async () => {
  if (testCacheDir) {
    await rm(testCacheDir, { recursive: true, force: true });
  }
  if (originalCacheDir === undefined) {
    delete process.env.PI_ROBLOX_DOCS_CACHE_DIR;
  } else {
    process.env.PI_ROBLOX_DOCS_CACHE_DIR = originalCacheDir;
  }
});

for (const toolName of cacheDependentTools) {
  test(`cache-dependent tool ${toolName} returns not_synced payload when cache is missing`, async () => {
    const { tools, pi } = createMockPi();
    registerRobloxDocsExtension(pi);

    const tool = tools.get(toolName);
    assert.ok(tool, `missing registerTool registration for ${toolName}`);

    const result = await tool.execute("test-call", toolParams[toolName], new AbortController().signal);
    const text = result.content?.[0]?.text ?? "";

    assert.match(text, /Roblox docs cache is missing\. Call roblox_sync first\./);
    assert.match(text, new RegExp(`Cache path: ${testCacheDir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    assert.equal(result.details?.error, "not_synced");
    assert.equal(result.details?.cacheDir, testCacheDir);
  });
}

for (const [className, expectedSubclass] of [["basepart", undefined], ["part", "Part"]]) {
  test(`roblox_get_member reports inheritance correctly for ${className}.Anchored`, async () => {
    await mkdir(testCacheDir, { recursive: true });
    await copyFile(new URL("./fixtures/member-inheritance-api-dump.json", import.meta.url), join(testCacheDir, "api-dump.json"));
    await writeFile(join(testCacheDir, "api-docs-en-us.json"), "{}", "utf8");
    const { tools, pi } = createMockPi();
    registerRobloxDocsExtension(pi);

    const result = await tools.get("roblox_get_member").execute("test-call", { className, memberName: "Anchored" });
    const lines = result.content[0].text.split("\n");

    assert.equal(lines[0], "PROPERTY: BasePart.Anchored");
    assert.deepEqual(lines.filter((line) => line.startsWith("Inherited by:")), expectedSubclass ? [`Inherited by: ${expectedSubclass}`] : []);
    assert.ok(lines.includes("DOCS: https://create.roblox.com/docs/reference/engine/classes/BasePart#Anchored"));
    assert.deepEqual(result.details, { className: "BasePart", memberName: "Anchored", memberType: "Property" });
  });
}

const memberNotFoundCases = [
  {
    name: "unknown class with a close match",
    params: { className: "Base", memberName: "Anchored" },
    text: 'Class "Base" not found. Did you mean: BasePart?',
    details: { error: "not_found", suggestions: ["BasePart"] },
  },
  {
    name: "unknown class without a close match",
    params: { className: "TweenServce", memberName: "Create" },
    text: 'Class "TweenServce" not found.',
    details: { error: "not_found", suggestions: [] },
  },
  {
    name: "unknown member on a known class",
    params: { className: "BasePart", memberName: "Anchor" },
    text: 'Member "Anchor" not found in BasePart. Similar: Anchored',
    details: { error: "not_found", suggestions: ["Anchored"] },
  },
];

for (const testCase of memberNotFoundCases) {
  test(`roblox_get_member reports ${testCase.name}`, async () => {
    await mkdir(testCacheDir, { recursive: true });
    await copyFile(new URL("./fixtures/member-inheritance-api-dump.json", import.meta.url), join(testCacheDir, "api-dump.json"));
    await writeFile(join(testCacheDir, "api-docs-en-us.json"), "{}", "utf8");
    const { tools, pi } = createMockPi();
    registerRobloxDocsExtension(pi);

    const result = await tools.get("roblox_get_member").execute("test-call", testCase.params);

    assert.equal(result.content[0].text, testCase.text);
    assert.deepEqual(result.details, testCase.details);
  });
}

const enumMissCases = [
  {
    name: "near-miss spelling",
    params: { enumName: "Materail" },
    text: 'Enum "Materail" not found. Did you mean: Material?',
    details: { error: "not_found", suggestions: ["Material"] },
  },
  {
    name: "separator alias",
    params: { enumName: "easing style" },
    text: 'Enum "easing style" not found. Did you mean: EasingStyle?',
    details: { error: "not_found", suggestions: ["EasingStyle"] },
  },
  {
    name: "prefix of a longer name",
    params: { enumName: "key" },
    text: 'Enum "key" not found. Did you mean: KeyCode?',
    details: { error: "not_found", suggestions: ["KeyCode"] },
  },
  {
    name: "no close match",
    params: { enumName: "NotAnEnum" },
    text: 'Enum "NotAnEnum" not found.',
    details: { error: "not_found", suggestions: [] },
  },
];

for (const testCase of enumMissCases) {
  test(`roblox_get_enum suggests enum lookup targets for ${testCase.name}`, async () => {
    await mkdir(testCacheDir, { recursive: true });
    await copyFile(new URL("./fixtures/enum-suggestions-api-dump.json", import.meta.url), join(testCacheDir, "api-dump.json"));
    await writeFile(join(testCacheDir, "api-docs-en-us.json"), "{}", "utf8");
    const { tools, pi } = createMockPi();
    registerRobloxDocsExtension(pi);

    const result = await tools.get("roblox_get_enum").execute("test-call", testCase.params);

    assert.equal(result.content[0].text, testCase.text);
    assert.deepEqual(result.details, testCase.details);
  });
}

test("roblox_get_enum keeps returning values for an exact enum name", async () => {
  await mkdir(testCacheDir, { recursive: true });
  await copyFile(new URL("./fixtures/enum-suggestions-api-dump.json", import.meta.url), join(testCacheDir, "api-dump.json"));
  await writeFile(join(testCacheDir, "api-docs-en-us.json"), "{}", "utf8");
  const { tools, pi } = createMockPi();
  registerRobloxDocsExtension(pi);

  const result = await tools.get("roblox_get_enum").execute("test-call", { enumName: "Material" });
  const text = result.content[0].text;

  assert.match(text, /^ENUM: Material\nValues \(2\):/);
  assert.match(text, /Plastic = 256/);
  assert.match(text, /Wood = 512/);
  assert.deepEqual(result.details, { enumName: "Material", itemCount: 2 });
});
