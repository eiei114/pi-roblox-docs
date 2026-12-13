import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import registerRobloxDocsExtension, {
  clearRobloxCache,
  defaultCacheDir,
  formatClearCacheMessage,
  inspectCacheHealth,
} from "../extensions/roblox-docs.ts";

let originalCacheDir;
let testCacheDir;

test.beforeEach(() => {
  originalCacheDir = process.env.PI_ROBLOX_DOCS_CACHE_DIR;
  testCacheDir = join(tmpdir(), `pi-roblox-docs-clear-cache-${process.pid}-${Math.random().toString(36).slice(2)}`);
  process.env.PI_ROBLOX_DOCS_CACHE_DIR = testCacheDir;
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

async function exists(target) {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

function createMockPi() {
  const commands = new Map();
  return {
    commands,
    pi: {
      on() {},
      registerTool() {},
      registerCommand(name, options) {
        commands.set(name, options);
      },
    },
  };
}

function createCommandContext({ hasUI, confirmResult }) {
  const notifications = [];
  const statuses = [];
  const confirms = [];
  return {
    notifications,
    statuses,
    confirms,
    ctx: {
      hasUI,
      signal: new AbortController().signal,
      ui: {
        notify(message, notifyType) {
          notifications.push({ message, notifyType });
        },
        setStatus(statusKey, statusText) {
          statuses.push({ statusKey, statusText });
        },
        async confirm(title, message) {
          confirms.push({ title, message });
          return confirmResult;
        },
      },
    },
  };
}

async function runClearCacheCommand(contextOptions) {
  const { commands, pi } = createMockPi();
  registerRobloxDocsExtension(pi);
  const command = commands.get("roblox:clear-cache");
  assert.ok(command, "missing registerCommand registration for roblox:clear-cache");
  const harness = createCommandContext(contextOptions);
  await command.handler("", harness.ctx);
  return harness;
}

async function seedSyncedCache() {
  await mkdir(testCacheDir, { recursive: true });
  await writeFile(join(testCacheDir, "api-dump.json"), JSON.stringify({ Version: 1, Classes: [], Enums: [] }), "utf8");
  await writeFile(join(testCacheDir, "api-docs-en-us.json"), "{}", "utf8");
  await writeFile(
    join(testCacheDir, "metadata.json"),
    JSON.stringify({ version: "test", language: "en-us", lastSync: new Date().toISOString() }),
    "utf8",
  );
  await writeFile(join(testCacheDir, "devforum-cache.json"), JSON.stringify({ version: 1, savedAt: new Date().toISOString(), entries: {} }), "utf8");
}

const OWNED_CACHE_FILES = ["api-dump.json", "api-docs-en-us.json", "devforum-cache.json", "metadata.json"];
const SYNC_REMINDER = "Run roblox_sync before roblox_search and other API lookups work again.";

test("clearRobloxCache on empty cache reports no deletion and reminds user to sync", async () => {
  const result = await clearRobloxCache();
  assert.equal(result.existed, false);
  assert.equal(result.cacheDir, testCacheDir);

  const message = formatClearCacheMessage(result);
  assert.match(message, /already empty/);
  assert.match(message, /roblox_sync/);
  assert.match(message, /roblox_search/);
});

test("clearRobloxCache after sync deletes package-owned cache and health reports empty state", async () => {
  await seedSyncedCache();

  const before = await inspectCacheHealth();
  assert.equal(before.hasApiDump, true);
  assert.equal(before.hasApiDocs, true);
  assert.equal(before.indexed, true);

  const result = await clearRobloxCache();
  assert.equal(result.existed, true);
  assert.equal(result.cacheDir, testCacheDir);

  const message = formatClearCacheMessage(result);
  assert.match(message, /cache cleared/);
  assert.match(message, /roblox_sync/);

  const after = await inspectCacheHealth();
  assert.equal(after.hasApiDump, false);
  assert.equal(after.hasApiDocs, false);
  assert.equal(after.indexed, false);
  assert.equal(after.cacheDir, testCacheDir);
});

test("clearRobloxCache in an external PI_ROBLOX_DOCS_CACHE_DIR deletes only package-owned files", async () => {
  await seedSyncedCache();
  await writeFile(join(testCacheDir, "notes.txt"), "unrelated", "utf8");
  await mkdir(join(testCacheDir, "nested"), { recursive: true });
  await writeFile(join(testCacheDir, "nested", "keep.json"), "{}", "utf8");

  const result = await clearRobloxCache();

  assert.equal(result.existed, true);
  assert.equal(result.cacheDir, testCacheDir);
  assert.equal(result.ownedFilesOnly, true);
  assert.deepEqual(result.deletedFiles, OWNED_CACHE_FILES);
  assert.equal(await exists(testCacheDir), true, "an external cache directory must survive the clear");
  assert.deepEqual((await readdir(testCacheDir)).sort(), ["nested", "notes.txt"]);
  assert.equal(await exists(join(testCacheDir, "nested", "keep.json")), true);

  const message = formatClearCacheMessage(result);
  assert.match(message, /cache cleared \(package-owned files only\)/);
  for (const name of OWNED_CACHE_FILES) {
    assert.ok(message.includes(join(testCacheDir, name)), `message must name the deleted path ${name}`);
  }
  assert.match(message, /\nKept: /);
  assert.match(message, /roblox_sync/);
});

test("clearRobloxCache removes the whole default OS cache directory", async () => {
  const home = await mkdtemp(join(tmpdir(), "pi-roblox-docs-default-cache-"));
  const savedEnv = { ...process.env };
  try {
    delete process.env.PI_ROBLOX_DOCS_CACHE_DIR;
    if (process.platform === "win32") {
      process.env.LOCALAPPDATA = home;
    } else {
      process.env.HOME = home;
    }
    process.env.XDG_CACHE_HOME = join(home, "xdg-cache");

    const cacheDir = defaultCacheDir();
    assert.ok(
      cacheDir.startsWith(home),
      `default cache dir ${cacheDir} must stay inside the temporary home ${home}`,
    );
    await mkdir(cacheDir, { recursive: true });
    await writeFile(join(cacheDir, "api-dump.json"), "{}", "utf8");
    await writeFile(join(cacheDir, "leftover.tmp"), "removed with the directory", "utf8");

    const result = await clearRobloxCache();

    assert.equal(result.cacheDir, cacheDir);
    assert.equal(result.existed, true);
    assert.equal(result.ownedFilesOnly, false);
    assert.deepEqual(result.deletedFiles, ["api-dump.json"]);
    assert.equal(await exists(cacheDir), false, "the package-owned default cache directory is removed wholesale");
    assert.equal(
      formatClearCacheMessage(result),
      `Roblox docs cache cleared.\nDeleted: ${cacheDir}\n\n${SYNC_REMINDER}`,
    );
  } finally {
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) delete process.env[key];
    }
    Object.assign(process.env, savedEnv);
    await rm(home, { recursive: true, force: true });
  }
});

test("/roblox:clear-cache completes without a confirmation prompt when the host has no UI", async () => {
  await seedSyncedCache();

  // confirmResult=false: an unguarded handler would cancel and delete nothing.
  const { notifications, statuses, confirms } = await runClearCacheCommand({ hasUI: false, confirmResult: false });

  assert.deepEqual(confirms, [], "a headless host must not be asked to confirm");
  assert.deepEqual(statuses, [{ statusKey: "roblox-docs", statusText: "roblox-docs: run roblox_sync" }]);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].notifyType, "info");
  assert.match(notifications[0].message, /cache cleared/);
  for (const name of OWNED_CACHE_FILES) {
    assert.ok(notifications[0].message.includes(join(testCacheDir, name)), `message must name the deleted path ${name}`);
  }
  assert.equal(await exists(testCacheDir), true);
  assert.deepEqual((await readdir(testCacheDir)).sort(), []);
});

test("/roblox:clear-cache keeps the confirmation prompt when a UI is available", async () => {
  await seedSyncedCache();

  const { notifications, statuses, confirms } = await runClearCacheCommand({ hasUI: true, confirmResult: true });

  assert.deepEqual(confirms, [{
    title: "Clear Roblox docs cache?",
    message: `Delete local cache at:\n${testCacheDir}\n\nProject files will not be touched.`,
  }]);
  assert.deepEqual(statuses, [{ statusKey: "roblox-docs", statusText: "roblox-docs: run roblox_sync" }]);
  assert.equal(notifications.length, 1);
  assert.match(notifications[0].message, /cache cleared/);
  assert.equal(await exists(join(testCacheDir, "api-dump.json")), false);
});

test("/roblox:clear-cache cancels without deleting when the confirmation is declined", async () => {
  await seedSyncedCache();

  const { notifications, statuses, confirms } = await runClearCacheCommand({ hasUI: true, confirmResult: false });

  assert.equal(confirms.length, 1);
  assert.deepEqual(statuses, []);
  assert.deepEqual(notifications, [{ message: "Cancelled Roblox docs cache clear.", notifyType: "info" }]);
  assert.equal(await exists(join(testCacheDir, "api-dump.json")), true);
});

