import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { blocks, definePlugin, storedCollection, testPlugin } from "../index.js";
import { validateManifest } from "../manifest.js";

test("definePlugin rejects unknown keys and non-function handlers", () => {
  assert.throws(() => definePlugin({ nope: {} }));
  assert.throws(() => definePlugin({ tools: { greet: 1 } }));
  assert.ok(definePlugin({ tools: { greet: () => "hi" } }));
});

test("testPlugin keeps storage per account and enforces network permissions", async () => {
  const plugin = definePlugin({
    tools: { bump: async (_args, ctx) => { const n = ((await ctx.storage.get("n")) || 0) + 1; await ctx.storage.set("n", n); return n; } },
    actions: { ping: async (_payload, ctx) => (await ctx.fetch("https://api.example.org/ping")).status },
    views: { home: async () => blocks.view("Home", blocks.text("hi")) },
    offline: { items: storedCollection("items") },
  });
  const bench = testPlugin(plugin, { permissions: ["network:api.example.org"], fetch: async () => ({ status: 204 }) });
  assert.equal(await bench.tool("bump"), 1);
  assert.equal(await bench.tool("bump", {}, { as: "other" }), 1);
  assert.equal(await bench.action("ping"), 204);
  await assert.rejects(testPlugin(plugin).action("ping"), { code: "network-denied" });
  assert.equal((await bench.view("home")).blocks[0].type, "text");
});

test("validateManifest and the CLI accept a minimal plugin", () => {
  const manifest = { manifestVersion: 1, id: "sample", name: "Sample", version: "1.0.0", description: "Sample plugin.", author: { name: "Sam" }, license: "MIT", noyau: ">=0.286.0", permissions: [], contributes: {} };
  assert.equal(validateManifest(manifest).ok, true);
  assert.equal(validateManifest({ ...manifest, id: "noyau-sample" }).ok, false);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "noyau-sdk-"));
  try {
    fs.writeFileSync(path.join(dir, "noyau-plugin.json"), JSON.stringify(manifest));
    execFileSync(process.execPath, [path.join(import.meta.dirname, "..", "bin", "noyau-plugin.js"), "validate", dir], { stdio: "pipe" });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
