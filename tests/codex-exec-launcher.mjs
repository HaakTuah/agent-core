// #534: importing the collector into a fresh launcher leaves its process and the child's settings alone.
// Load only Node built-ins before the probe. Other core imports can guard the process themselves.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";

const settings = {
  GIT_DIR: "fixture-git-dir", GIT_WORK_TREE: "fixture-work-tree", GIT_EDITOR: "fixture-git-editor",
  GIT_CONFIG_GLOBAL: "fixture-global-config", GIT_TERMINAL_PROMPT: "1", EDITOR: "fixture-editor",
  CORE_PRINTER_MARK: "1234567890abcdef1234567890abcdef",
};
Object.assign(process.env, settings);
const initial = { ...process.env };
const unchanged = () => Object.keys(process.env).length === Object.keys(initial).length &&
  Object.entries(initial).every(([name, value]) => process.env[name] === value);

const { codexExecUsage } = await import("../scripts/codex-exec-usage.mjs");
const importUnchanged = unchanged();
const jsonl = [
  { type: "thread.started", thread_id: "11111111-1111-4111-8111-111111111111" },
  { type: "turn.started" },
  { type: "turn.completed", usage: { input_tokens: 12, cached_input_tokens: 4, output_tokens: 3 } },
].map(event => JSON.stringify(event) + "\n").join("");
const program = `
  const settings = ${JSON.stringify(settings)};
  if (!Object.entries(settings).every(([name, value]) => process.env[name] === value)) process.exit(44);
  process.stdout.write(${JSON.stringify(jsonl)});
  process.exitCode = Number(process.argv[1]);
`;

async function launch(exit) {
  const child = spawn(process.execPath, ["--input-type=module", "-e", program, String(exit)], {
    stdio: ["ignore", "pipe", "ignore"],
  });
  return Promise.all([codexExecUsage(child), once(child, "close")]);
}

const [successful, failed] = await Promise.all([launch(0), launch(7)]);
assert.ok(importUnchanged && unchanged() && successful[1][0] !== 44 && failed[1][0] !== 44,
  "launcher import and both child outcomes must preserve inherited environment settings");
assert.deepEqual(successful, [
  "Observed tokens (Codex exec turn): input 12, read 4, uncached 8, written unknown, output 3, reasoning unknown, total 15.",
  [0, null],
]);
assert.deepEqual(failed, ["", [7, null]]);
console.log("ok   launcher and child settings survive import and both outcomes");
