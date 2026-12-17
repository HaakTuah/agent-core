// #534: only an explicitly configured launcher can supply usage for the one current session.
// Exercise the process contract without installing ccusage or touching any real session.
import fs from "node:fs";
import path from "node:path";
import { currentUsage } from "../scripts/current-usage.mjs";
import { observationLine } from "../scripts/usage.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const home = fs.realpathSync(scratchDir("usage-source-"));
const codex = path.join(home, ".codex"), claude = path.join(home, ".claude");
const tool = path.join(home, "tools"), checkout = path.join(home, "project");
for (const dir of [tool, codex, claude, checkout, path.join(checkout, ".git")]) fs.mkdirSync(dir);
const name = process.platform === "win32" ? "ccusage.exe" : "ccusage";
const file = path.join(tool, name), local = path.join(checkout, name);
const alias = path.join(home, name);
for (const at of [file, local]) fs.writeFileSync(at, "");
fs.linkSync(local, alias);
const id = "12345678-1234-1234-1234-123456789abc", other = id.replace("abc", "def");
const base = { HOME: home, AGENT_CORE_CCUSAGE: file, PATH: checkout, PRIVATE: "private" };
const env = { ...base, CODEX_THREAD_ID: id };
const native = (source, snapshot) => JSON.stringify({ expectedId: id, source, snapshot });
const total = { inputTokens: 11, outputTokens: 2, totalTokens: 13, cachedInputTokens: 5, reasoningOutputTokens: 1 };
const notice = native("codex-thread", { threadId: id, turnId: "private", tokenUsage: { total } });
const threadUsage = { threadId: id, groups: [{ totalTokens: 13, model: "private", reasoningEffort: "high" }] };
const estimate = native("codex-account", { threadUsage });
const calls = [];
const record = result => (at, args, options) => {
  calls.push({ at, args, options });
  return args[0] === "--version" ? "ccusage 20.1.3\n" : result;
};
const read = (text, settings = {}) => currentUsage({ ...env, AGENT_CORE_USAGE: text, ...settings }, record(""));
const observed = read(estimate);
ok(observed?.groups[0].model === "private" && observed.groups[0].effort === "high" &&
  observationLine(observed) === "Observed tokens (Codex thread estimate): input unknown, read unknown, written unknown, output unknown, reasoning unknown, total 13.",
"only the private caller receives group settings");
ok(read(notice)?.counts.reasoning === 1 && read(notice.padEnd(1 << 20))?.counts.total === 13 &&
  [notice.padEnd(1 << 20) + " ", notice.replace(id, other), estimate.replaceAll(id, other), {}, 17, "", null,
    notice.replace('"total":', '"total":{},"total":'), notice.replace('"private"', '"../file"'),
    notice.replace('"private"', '"<tag>"'), notice.replace('"totalTokens":13', '"totalTokens":-1'),
    native("codex-account", { threadUsage, summary: {} }), native("codex-account", { threadUsage, dailyUsageBuckets: [] })]
    .every(text => read(text) === null) && !read(notice, { CODEX_THREAD_ID: undefined, CLAUDE_CODE_SESSION_ID: id }) && !calls.length,
"only matching scoped reports within the byte bound, without fallback to a second source");

for (const change of [{ AGENT_CORE_CCUSAGE: undefined }, { CODEX_THREAD_ID: undefined }, { CODEX_THREAD_ID: "../file" },
  { CODEX_THREAD_ID: "--help" }, { CLAUDE_CODE_SESSION_ID: id }, { CODEX_HOME: checkout }, { CODEX_HOME: "other" },
  { AGENT_CORE_CCUSAGE: alias }, { AGENT_CORE_CCUSAGE: name }, { AGENT_CORE_CCUSAGE: local }, { AGENT_CORE_CCUSAGE: tool }]) {
  currentUsage({ ...env, ...change }, record(""));
}
ok(!calls.length, "no PATH search, checkout data or executable, ambiguous provider, malformed or missing id");
const model = { inputTokens: 6, cacheReadTokens: 5, cacheCreationTokens: 0, outputTokens: 2 };
const counts = { ...model, reasoningOutputTokens: 1, totalTokens: 13 };
const directory = "2026/12/15", sessionFile = "rollout-2026-12-15T01-02-03-" + id;
const report = JSON.stringify({ directory, sessionFile, sessionId: directory + "/" + sessionFile,
  ...counts, models: { sample: { ...counts, isFallback: false } } });
const selected = currentUsage(env, record(report));
const chosen = currentUsage({ ...base, CLAUDE_CODE_SESSION_ID: id, CLAUDE_CONFIG_DIR: claude }, record(JSON.stringify({
  sessionId: id, totalTokens: 15, modelBreakdowns: [{ ...model, modelName: "sample", cacheCreationTokens: 2 }] })));
ok(selected?.counts.total === 13 && selected.counts.written === null && chosen?.counts.total === 15 &&
  calls.length === 4 && calls[0].args.join() === "--version" && calls[2].args.join() === "--version" &&
  calls[1].args.join(" ") === "codex session --id " + id + " --json --offline --no-cost" &&
  calls[3].args.join(" ") === "claude session --id " + id + " --json --offline --no-cost",
"each provider receives just the selected session request after the version check");
ok(calls.length === 4 && calls.every(({ at, options: settings }, i) => {
  const { cwd, env, stdio, maxBuffer, timeout, killSignal, shell } = settings;
  return at === file && cwd === tool && env.HOME === tool && env.CCUSAGE_TELEMETRY_DISABLED === "1" &&
    env.CODEX_HOME === (i === 1 ? codex : undefined) && env.CLAUDE_CONFIG_DIR === (i === 3 ? claude : undefined) &&
    !env.PRIVATE && !env.PATH && !shell && stdio.join() === "ignore,pipe,ignore" &&
    maxBuffer === 1 << 20 && timeout === 5000 && killSignal === "SIGKILL";
}), "only the provider directory, isolated home and telemetry switch, no stdin, bounded request and private errors");
ok(!currentUsage(env, () => { throw new Error("private"); }) &&
  !currentUsage(env, (_, args) => args[0] === "--version" ? "ccusage 20.2.0" : report) &&
  [report.padEnd((1 << 20) + 1), report.replaceAll(id, other), report.replace('"models":', '"models":{},"models":'), "{}", ""]
    .every(result => currentUsage(env, record(result)) === null),
"tool errors, version drift, wrong session, duplicate keys and missing data yield no observation");
done("current usage");
