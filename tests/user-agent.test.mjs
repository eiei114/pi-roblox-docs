import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { USER_AGENT } from "../extensions/roblox-docs.ts";

const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));

test("outbound User-Agent reports the package.json version", () => {
  assert.equal(
    USER_AGENT,
    `pi-roblox-docs/${packageJson.version}`,
    "User-Agent drifted from package.json version; releases must not leave a stale identifier in fetchText",
  );
});

test("User-Agent is a single-line ASCII header value with the pi-roblox-docs prefix", () => {
  assert.match(USER_AGENT, /^pi-roblox-docs\/[\x21-\x7E]+$/);
});
