// Launcher observations, private legacy files, helper marks and context in synthetic projects.
// No provider account or live session needed.
//
//   node tests/session-cost-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { context, contextLine, cost, line, MARGIN, MARK, markOf, MIN_MARK, ownRecord, pointOf, records, setPoint, variablePoint } from "../scripts/session-cost.mjs";
import { loadedBy, root, scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const answer = (id, model, usage) => JSON.stringify({ type: "assistant", message: { id, model, usage } });
const usage = (i, w, r, o) => ({ input_tokens: i, cache_creation_input_tokens: w, cache_read_input_tokens: r, output_tokens: o });

const own = [answer("a1", "claude-opus-9", usage(10, 100, 1000, 5)), answer("a1", "claude-opus-9", usage(10, 100, 1000, 7)),
  '{"type":"user","message":{"content":"a line about \\"usage\\" that is no answer"}}',
  answer("a2", "claude-opus-9", usage(1, 0, 2000, 3))].join("\n");
const helper = [answer("h1", "claude-haiku-9", usage(2, 20, 0, 1)), answer("h2", "some-other-model", usage(0, 0, 0, 0))].join("\n");
const c = cost([own, helper]);
ok(c.answers === 4 && c.sum.input_tokens === 13 && c.sum.cache_creation_input_tokens === 120 && c.sum.cache_read_input_tokens === 3000 && c.sum.output_tokens === 11,
  "every answer once, by its id, its last count kept, including a helper's answers and observed zeros", JSON.stringify(c));
ok(c.families.join() === "Haiku,Opus", "models by family alone, a model of no known family unnamed", c.families.join());
ok(line(c) === "Session so far: 4 answers (Haiku, Opus); tokens in 13, cache written 120, cache read 3,000, out 11.", "the line", line(c));
for (const model of ["unrelated-nonopus", "x-sonnet-experiment", "claude-opusx"]) {
  ok(line(cost([answer("unknown", model, usage(2, 3, 4, 5))])) ===
    "Session so far: 1 answers; tokens in 2, cache written 3, cache read 4, out 5.",
    `complete counters remain reportable without inferring a family from ${model}`);
}
ok(line(cost([answer("known", "CLAUDE-3-5-SoNnEt-20241022", usage(2, 3, 4, 5))])) ===
  "Session so far: 1 answers (Sonnet); tokens in 2, cache written 3, cache read 4, out 5.",
  "a supported Claude model with a version prefix still reports its family");
ok(line(cost([])) === "" && line(cost(["{}\n"])) === "", "nothing to say where there is no answer");
ok(cost([answer("#pulls", "claude-opus-9", usage(1, 1, 1, 1))]).answers === 0, "a reserved id beginning with # cannot count as an answer");

// Keep the original JSON numbers: serializing fixtures would round invalid counts before the reader sees them.
const rounded = '{"type":"assistant","message":{"model":"claude-opus-4","id":"id1","usage":{"input_tokens":55.000000000000001,"cache_creation_input_tokens":0,"cache_read_input_tokens":0,"output_tokens":1e-8900}}}';
const whole = rounded.replace("55.000000000000001", "55").replace("1e-8900", "0");
ok(line(cost([rounded])) === "", "a helper cannot report rounded input and underflowed output as whole counts");
ok(line(cost([whole])) === "Session so far: 1 answers (Opus); tokens in 55, cache written 0, cache read 0, out 0.",
  "the adjacent whole-number helper counts still report exactly");
for (const [field, good, fraction] of [
  ["input_tokens", "55", "54.999999999999999"],
  ["cache_creation_input_tokens", "0", "1e-8900"],
  ["cache_read_input_tokens", "0", "-1e-8900"],
  ["output_tokens", "0", "1e-8900"],
]) {
  const malformed = whole.replace(`"${field}":${good}`, `"${field}":${fraction}`);
  ok(line(cost([malformed])) === "", `a fractional ${field} with all other counters valid withholds the helper total`);
}
const escaped = rounded.replace('"input_tokens"', String.raw`"\u0069nput_tokens"`).replace("1e-8900", "0");
ok(line(cost([escaped])) === "", "escaping a counter key in JSON cannot obscure its fractional value");
const unrelated = whole.replace('"usage":', '"other":{"input_tokens":1e-8900},"usage":');
ok(line(cost([unrelated])) === line(cost([whole])) && context(unrelated) === 55,
  "only counters in the answer's usage object affect the observation");
ok(context(whole.replace('"cache_read_input_tokens":0', '"cache_read_input_tokens":11')) === 66 &&
  context(rounded.replace('"cache_read_input_tokens":0', '"cache_read_input_tokens":11')) === 11,
  "context keeps usable input counts without treating a rounded fraction as a whole count");

const tmp = scratchDir("session-cost-test-");
const session = "01234567-89ab-cdef-0123-456789abcdef", other = "11111111-2222-3333-4444-555555555555";
const project = path.join(tmp, "projects", "-some-folder");
fs.mkdirSync(path.join(project, session, "subagents"), { recursive: true });
fs.writeFileSync(path.join(project, `${session}.jsonl`), own);
fs.writeFileSync(path.join(project, session, "subagents", "agent-1.jsonl"), helper);
fs.writeFileSync(path.join(project, session, "subagents", "agent-1.meta.json"), "{}");
fs.writeFileSync(path.join(project, `${other}.jsonl`), answer("x1", "claude-opus-9", usage(999, 999, 999, 999)));
ok(records(tmp, session).length === 2 && line(cost(records(tmp, session))) === line(c), "a session's own record and its helpers', and no other session's");
ok(records(tmp, "../../etc").length === 0 && records(tmp, undefined).length === 0 && records(path.join(tmp, "nowhere"), session).length === 0, "a session id of another shape, none, or no folder: no record");

const script = fileURLToPath(new URL("../scripts/session-cost.mjs", import.meta.url));
const launcher = fileURLToPath(new URL("./codex-exec-launcher.mjs", import.meta.url));
const launched = spawnSync(process.execPath, [launcher], { encoding: "utf8", env: { PATH: process.env.PATH } });
ok(launched.status === 0 && launched.stdout.includes("launcher and child settings survive") && !launched.stderr,
  "a fresh launcher can import the collector and start successful and failed children with its settings intact", launched.stderr);
const nowhere = scratchDir("session-cost-cwd-");
const run = (env, ...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8", cwd: env.cwd ?? nowhere, env: { PATH: process.env.PATH, GIT_CEILING_DIRECTORIES: path.dirname(nowhere), ...env } });
const at = { CLAUDE_CONFIG_DIR: tmp, CLAUDE_CODE_SESSION_ID: session };
const dir = path.join(tmp, "session-cost"), tally = path.join(dir, `${session}.json`);
let r = run(at);
ok(r.status === 0 && !r.stderr && !r.stdout && !fs.existsSync(dir), "no snapshot, no line or private tally even with local records");
fs.mkdirSync(dir, { recursive: true });
const before = JSON.stringify({ prior: [10, 1, 2, 3, "Opus"], "#pulls": [["other", ["prior"]]] });
fs.writeFileSync(tally, before);
const branch = scratchDir("session-cost-branch-");
const init = spawnSync("git", ["init", "-q", "-b", "new-work"], { cwd: branch });
r = run({ ...at, cwd: branch });
ok(init.status === 0 && r.status === 0 && !r.stderr && !r.stdout && fs.readFileSync(tally, "utf8") === before,
  "switching branches cannot assign earlier answers to this change or rewrite a historical tally");
r = run({ CLAUDE_CONFIG_DIR: tmp });
ok(r.status === 0 && r.stdout === "" && r.stderr === "", "with no session id it prints nothing and exits 0");
r = run({ CLAUDE_CONFIG_DIR: path.join(tmp, "nowhere"), CLAUDE_CODE_SESSION_ID: session });
ok(r.status === 0 && r.stdout === "" && r.stderr === "", "with no record it prints nothing and exits 0");

// A synced copy with its scripts alone. A launcher snapshot cannot borrow or update the Claude tally.
{
  const dir = path.join(nowhere, "core", "scripts");
  fs.mkdirSync(dir, { recursive: true });
  for (const name of loadedBy("session-cost.mjs")) fs.copyFileSync(path.join(root, "scripts", name), path.join(dir, name));
  const raw = JSON.stringify({ expectedId: session, source: "codex-account", snapshot: {
    threadUsage: { threadId: session, groups: [{ totalTokens: 600 }] } } });
  const read = (input, ...extra) => spawnSync(process.execPath, ["core/scripts/session-cost.mjs", "--usage", ...extra],
    { encoding: "utf8", input, cwd: nowhere, env: { CLAUDE_CONFIG_DIR: tmp, CLAUDE_CODE_SESSION_ID: session } });
  const claude = (total, fresh) => JSON.stringify({ expectedId: session, source: "ccusage-claude",
    snapshot: { sessionId: session, totalTokens: total, modelBreakdowns: [{
      modelName: "claude-sonnet-4-20250514", inputTokens: fresh, cacheReadTokens: 600,
      cacheCreationTokens: 300, outputTokens: 200 }] } });
  const current = { CODEX_THREAD_ID: session, AGENT_CORE_USAGE: raw };
  const report = run(current);
  const rounded = raw.replace('"totalTokens":600', '"totalTokens":600.000000000000000001');
  ok([read(rounded), run({ ...current, AGENT_CORE_USAGE: rounded })].every(r => r.status === 0 && !r.stdout && !r.stderr),
    "rounded wire counters stay silent in the explicit and implicit CLI");
  ok(report.status === 0 && !report.stderr && report.stdout && report.stdout === read(raw).stdout &&
    !run({ ...current, CODEX_THREAD_ID: other }).stdout && !run(current, "--helper", "helper-test").stdout &&
    !run(current, "--context").stdout && !run(current, "--usage").stdout,
  "ordinary invocation picks up only the matching current thread, separately from explicit modes");
  const sdk = JSON.stringify({ expectedId: session, source: "claude-sdk-result", snapshot: {
    type: "result", session_id: session, modelUsage: {
      "sample-model": { inputTokens: 11, cacheReadInputTokens: 5, cacheCreationInputTokens: 0, outputTokens: 2 },
    },
  } });
  const sdkEnv = { ...at, AGENT_CORE_USAGE: sdk };
  const sdkResult = run(sdkEnv);
  ok(sdkResult.status === 0 && !sdkResult.stderr && sdkResult.stdout === read(sdk).stdout &&
    sdkResult.stdout === "Observed tokens (Claude SDK result snapshot): input 16, read 5, written 0, output 2, reasoning unknown, total 18.\n" &&
    !run({ ...sdkEnv, CLAUDE_CODE_SESSION_ID: other }).stdout &&
    !run({ ...sdkEnv, CODEX_THREAD_ID: session }).stdout && !run(sdkEnv, "--usage").stdout,
  "the ordinary and explicit CLI print the scoped Claude SDK result from the matching launcher alone");
  const first = read(claude(5100, 4000)), second = read(claude(3100, 2000));
  ok(first.stdout.startsWith("Selected tokens (") && first.stdout.endsWith("subtotal 5100.\n") &&
    second.stdout.startsWith("Selected tokens (") && second.stdout.endsWith("subtotal 3100.\n") &&
    !second.stdout.includes(session) && !second.stdout.includes("This pull request"),
  "a smaller retained Claude snapshot replaces the larger one without inventing a share or leaking its id");
  const bound = 1 << 20;
  const enough = read(raw.padEnd(bound));
  ok(enough.status === 0 && !enough.stderr && enough.stdout.trim() === "Observed tokens (Codex thread estimate): input unknown, read unknown, written unknown, output unknown, reasoning unknown, total 600." &&
    read(raw).stdout === enough.stdout, "a copied CLI reads a snapshot at the bound without any package, replaying it changes no amount");
  ok([read(raw.padEnd(bound + 1)), read(raw, "--context"), read(""), read("private")].every(result =>
    result.status === 0 && !result.stdout && !result.stderr) && fs.readFileSync(tally, "utf8") === before,
  "oversize, mixed modes, missing input or malformed JSON give no line and never fall back to or update Claude");
}

// A helper's own line (#2463): the one helper whose brief holds the mark, never the session's own record, nor a helper
// that met the mark only later in its work.
const helped = scratchDir("session-cost-helper-"), helpers = path.join(helped, "projects", "-some-folder", session, "subagents");
fs.mkdirSync(helpers, { recursive: true });
const opening = content => JSON.stringify({ isSidechain: true, type: "user", message: { content } });
const brief = mark => opening(`Review it, then run the script with --helper ${mark}.`);
const reviewer = [brief("review-2481-c4ddc68"), answer("r1", "claude-sonnet-9", usage(3, 30, 300, 4))].join("\n");
fs.writeFileSync(path.join(helped, "projects", "-some-folder", `${session}.jsonl`), [own, brief("review-2481-c4ddc68")].join("\n"));
fs.writeFileSync(path.join(helpers, "agent-1.jsonl"), reviewer);
fs.writeFileSync(path.join(helpers, "agent-2.jsonl"), [brief("design-2481-c4ddc68"), helper, brief("review-2481-c4ddc68")].join("\n"));
r = run({ CLAUDE_CONFIG_DIR: helped, CLAUDE_CODE_SESSION_ID: session }, "--helper", "review-2481-c4ddc68");
ok(r.status === 0 && r.stdout.trim() === line(cost([reviewer])) && line(cost([reviewer])).startsWith("Session so far: 1 answers (Sonnet)"),
  "--helper prints the line of the one helper whose brief holds its mark, not the session's own nor a helper that met it later", `${r.status} ${r.stdout} ${r.stderr}`);
fs.writeFileSync(path.join(helpers, "agent-3.jsonl"), [brief("review-2481-c4ddc68"), helper].join("\n"));
r = run({ CLAUDE_CONFIG_DIR: helped, CLAUDE_CODE_SESSION_ID: session }, "--helper", "review-2481-c4ddc68");
const bad = run({ CLAUDE_CONFIG_DIR: helped, CLAUDE_CODE_SESSION_ID: session }, "--helper", "a b");
ok(r.status === 0 && r.stdout === "" && bad.status === 2 && /Mend: give that mark/u.test(bad.stderr),
  "a mark two helpers hold prints nothing, never a guess; a mark of another shape fails, saying the mend", `${r.stdout} ${bad.status} ${bad.stderr}`);

const helperPath = path.join(helpers, "agent-3.jsonl");
const readHelper = mark => run({ CLAUDE_CONFIG_DIR: helped, CLAUDE_CODE_SESSION_ID: session }, "--helper", mark);
const quiet = result => result.status === 0 && !result.stdout && !result.stderr;
const reviewerPath = path.join(helpers, "agent-1.jsonl"), reviewMark = "review-2481-c4ddc68";
for (const opening of [
  brief(reviewMark).replace('"type":"user"', '"type":"user","type":"user"'),
  brief(reviewMark).replace('"isSidechain":true', '"isSidechain":true,"isSidechain":false'),
]) {
  const ambiguous = [opening, helper].join("\n");
  for (const [first, last] of [[reviewer, ambiguous], [ambiguous, reviewer]]) {
    fs.writeFileSync(reviewerPath, first);
    fs.writeFileSync(helperPath, last);
    ok(quiet(readHelper(reviewMark)), "a competing opening with duplicate keys leaves helper selection ambiguous in either file order");
  }
}
fs.writeFileSync(reviewerPath, reviewer);
const punctuatedMark = "review-1234.v1";
for (const longer of [`pre-${punctuatedMark}`, `${punctuatedMark}-next`, `${punctuatedMark}.next`, `${punctuatedMark}_next`]) {
  fs.writeFileSync(helperPath, [brief(longer), answer("r2", "claude-opus-9", usage(7, 0, 0, 12))].join("\n"));
  ok(quiet(readHelper(punctuatedMark)), `a substring of ${longer} cannot select that helper`);
  ok(readHelper(longer).stdout.includes("tokens in 7, cache written 0, cache read 0, out 12."), "the longer mark still selects its own helper");
}
const quoted = [{ type: "text", text: `For the report, use \`--helper ${punctuatedMark}\`.` }];
const complete = answer("r2", "claude-opus-9", usage(0, 0, 0, 12));
fs.writeFileSync(helperPath, [opening(`Use the mark \`${punctuatedMark}.\`.`), complete].join("\n"));
ok(quiet(readHelper(punctuatedMark)) && readHelper(`${punctuatedMark}.`).stdout.includes("out 12."),
  "a quoted trailing period belongs to the mark");
fs.writeFileSync(helperPath, [opening(quoted), complete, complete, answer("r2", "claude-opus-9", usage(0, 0, 0, 13))].join("\n"));
const observed = readHelper(punctuatedMark);
ok(observed.status === 0 && observed.stderr === "" && observed.stdout === "Session so far: 1 answers (Opus); tokens in 0, cache written 0, cache read 0, out 13.\n",
  "a mark in a brief's text block counts observed zeros and keeps the latest cumulative output once", observed.stdout);
const noModel = answer("r2", undefined, usage(0, 0, 0, 13));
fs.writeFileSync(helperPath, [brief(punctuatedMark), complete, noModel].join("\n"));
ok(readHelper(punctuatedMark).stdout === observed.stdout, "a later snapshot can omit the same answer's already observed model");
ok(line(cost([noModel])) === "Session so far: 1 answers; tokens in 0, cache written 0, cache read 0, out 13.",
  "complete usage with no observed model reports counts without a model label");
const initial = answer("r2", "claude-opus-9", usage(0, 0, 0, 0));
const later = answer("r2", "claude-opus-9", usage(0, 0, 0, 900));
fs.writeFileSync(helperPath, [brief(punctuatedMark), initial, '{"type":"progress"}', later].join("\n"));
ok(readHelper(punctuatedMark).stdout.endsWith("out 900.\n"), "a metadata row without usage leaves a classified output update readable");
for (const unclassified of [later.replace('"type":"assistant",', ""), later.replace('"type":"assistant"', '"type":"progress"'),
  JSON.stringify({ usage: usage(0, 0, 0, 900) })]) {
  fs.writeFileSync(helperPath, [brief(punctuatedMark), initial, unclassified].join("\n"));
  ok(quiet(readHelper(punctuatedMark)), "a usage-bearing row with no assistant type cannot leave a plausible subtotal");
}
for (const [defect, ...rows] of [
  ["an absent count", answer("r3", "claude-opus-9", usage(0, undefined, 0, 1))],
  ["an absent usage object", answer("r3", "claude-opus-9")],
  ["a null count", answer("r3", "claude-opus-9", usage(0, null, 0, 1))],
  ["a negative count", answer("r3", "claude-opus-9", usage(0, -1, 0, 1))],
  ["a string count", answer("r3", "claude-opus-9", usage(0, "0", 0, 1))],
  ["a raw fractional count", rounded],
  ["an unsafe count", answer("r3", "claude-opus-9", usage(0, 0, 0, Number.MAX_SAFE_INTEGER + 1))],
  ["an unsafe sum", answer("r3", "claude-opus-9", usage(0, 0, 0, Number.MAX_SAFE_INTEGER))],
  ["conflicting input snapshots", answer("r2", "claude-opus-9", usage(1, 0, 0, 13))],
  ["a falling output snapshot", answer("r2", "claude-opus-9", usage(0, 0, 0, 11))],
  ["conflicting model families", answer("r2", "claude-sonnet-9", usage(0, 0, 0, 13))],
  ["conflicting models across an omitted model", noModel, answer("r2", "claude-sonnet-9", usage(0, 0, 0, 13))],
  ["conflicting model versions in the same family", answer("r2", "claude-opus-8", usage(0, 0, 0, 13))],
  ["a duplicate type that hides an answer", complete.replace('"type":"assistant"', '"type":"assistant","type":"user"')],
  ["a repeated counter key", complete.replace('"input_tokens":0', '"input_tokens":1,"input_tokens":0')],
  ["a truncated row", complete.slice(0, -1)],
]) {
  fs.writeFileSync(helperPath, [brief(punctuatedMark), complete, ...rows].join("\n"));
  ok(quiet(readHelper(punctuatedMark)), `the selected helper prints nothing with ${defect}`);
}

// A project can also have no writable provider directory.
const blocked = path.join(tmp, "blocked");
fs.mkdirSync(path.join(blocked, "projects", "-f"), { recursive: true });
fs.writeFileSync(path.join(blocked, "projects", "-f", `${session}.jsonl`), own);
fs.writeFileSync(path.join(blocked, "session-cost"), "a file where the tallies' folder would be");

ok(context(own) === 2001, "context counts the newest answer's input and cache reads");
ok(context([own, 'not JSON "usage"', answer("partial", "claude-opus-9", { cache_read_input_tokens: 11 })].join("\n")) === 11,
  "the historical context reader skips malformed rows and keeps partial context counts");
ok(context(helper.split("\n")[0]) === 22, "context includes cache writes");
ok(context("") === 0, "an empty record has no context");

// A sidechain can share the main record. It still costs tokens, but has its own context (#2069).
const main = answer("main", "claude-opus-9", usage(290, 6000, 100000, 8));
const larger = JSON.parse(answer("larger", "claude-opus-9", usage(46, 4000, 190000, 1)));
const side = JSON.stringify({ ...larger, isSidechain: true }), inThread = JSON.stringify({ ...larger, isSidechain: false });
const mixed = [main, side].join("\n");
ok(context(mixed) === 106290 && context(side) === 0, "only a main answer supplies context, even with a later sidechain answer", String(context(mixed)));
ok(context([main, inThread].join("\n")) === 194046 && context([side, main].join("\n")) === 106290, "the latest main answer counts with a false or absent sidechain flag");
ok(cost([mixed]).answers === 2 && cost([mixed]).sum.cache_read_input_tokens === 290000, "the cost still includes the sidechain");
fs.writeFileSync(path.join(project, `${other}.jsonl`), mixed);
r = run({ CLAUDE_CONFIG_DIR: tmp, CLAUDE_CODE_SESSION_ID: other }, "--context", "--condenses", "195000");
ok(r.status === 0 && r.stdout === "Context now: 106,290 tokens, under the hand-over mark of 175,000.\n", "a sidechain above the mark cannot trigger a hand-over", r.stdout);
ok(ownRecord(blocked, session) === own && ownRecord(blocked, "not a session") === "", "a session's own record alone, none for an id of another shape");
r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session }, "--context");
ok(r.status === 0 && r.stdout === "Context now: 2,001 tokens, under the hand-over mark of 200,000.\n", "--context prints the newest answer's context against the mark", `${r.status} ${r.stdout}`);
r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session }, "--context", "--condenses", "120000");
ok(r.status === 0 && r.stdout === "Context now: 2,001 tokens, under the hand-over mark of 100,000.\n", "with a --condenses, the mark sits MARGIN below it", `${r.status} ${r.stdout}`);
ok(markOf(undefined) === MARK && markOf(224000) === 200000 && markOf(784000) === MARK && markOf(144000) === 124000 && markOf(MIN_MARK + MARGIN) === MIN_MARK && markOf(MIN_MARK + MARGIN - 1) === MARK && markOf(MARGIN + 1) === MARK && markOf(1) === MARK && markOf(0) === MARK && markOf(1.5) === MARK,
  "the mark: MARK, or MARGIN below where the session condenses where that is lower; MARK where none is shown or it would leave a mark under MIN_MARK, so never a mark of 0");
ok(contextLine(200000, 200000).includes("under") && contextLine(200001, 200000).includes("past"), "the context counts as past the mark only above it");
for (const bad of [[], ["x"], ["0"], ["-1"], ["2.5"], ["1e6"], ["9999999999"]]) {
  r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session }, "--context", "--condenses", ...bad);
  ok(r.status === 2 && r.stdout === "" && /^FAIL: --condenses .* Mend: /u.test(r.stderr), `a --condenses it cannot read fails, saying the mend: ${JSON.stringify(bad)}`, `${r.status} ${r.stdout} ${r.stderr}`);
}
for (const low of ["1", String(MARGIN), String(MIN_MARK + MARGIN - 1)]) {
  r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session }, "--context", "--condenses", low);
  ok(r.status === 2 && r.stdout === "" && /^FAIL: --condenses \d+ leaves too little room .* Mend: /u.test(r.stderr), `a --condenses that leaves a mark under the minimum is refused, saying the mend: ${low}`, `${r.status} ${r.stdout} ${r.stderr}`);
  ok(r.stderr.slice(r.stderr.indexOf("Mend: ")) ===
    "Mend: your tool condenses too early for a hand-over by context. Each time it condenses, reread your hand-off and continue.\n",
    `at ${low}, explain how to continue without offering an unreachable mark (#1543)`, r.stderr);
}
r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session }, "--condenses", "224000");
ok(r.status === 2 && r.stdout === "" && /^FAIL: --condenses is read only with --context\. Mend: /u.test(r.stderr), "--condenses without --context fails, saying the mend", `${r.status} ${r.stdout} ${r.stderr}`);
r = run({ CLAUDE_CONFIG_DIR: blocked }, "--context");
ok(r.status === 0 && r.stdout === "" && !r.stderr, "--context says nothing where it cannot tell", `${r.status} ${r.stdout}`);

// ---- the point the project sets to condense at (#2147, #2159) ----
// `autoCompactWindow` is the context window; Claude Code condenses at the window less a 20,000 reserve, times the percentage of
// CLAUDE_AUTOCOMPACT_PCT_OVERRIDE (Claude's cloud sets 80), but never past the window less 33,000, the point without a percentage.
// Measured on 5 December 2026 in one such environment (`autocompact_state.threshold`): window 200,000 -> 144,000; 270,000 -> 200,000;
// 1,000,000 -> 784,000.
const cloud = { CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: "80" };
ok(pointOf(200000, 80) === 144000 && pointOf(270000, 80) === 200000 && pointOf(1000000, 80) === 784000, "the point a window makes under the cloud's 80%, as three sessions' records measured it (#2159)");
ok(pointOf(270000) === 237000 && pointOf(400000) === 367000 && pointOf(1000000) === 967000 && pointOf(270000, 100) === pointOf(270000) && pointOf(270000, 95) === 237000, "without the percentage, the window less 33,000 as Claude Code's documentation gives it; a percentage never takes it past that");
const settingsAt = (dir, settings) => { fs.mkdirSync(path.join(dir, ".claude"), { recursive: true }); fs.writeFileSync(path.join(dir, ".claude", "settings.json"), typeof settings === "string" ? settings : JSON.stringify(settings)); };
const setProject = scratchDir("session-cost-set-");
settingsAt(setProject, { autoCompactWindow: 270000 });
ok(setPoint(cloud, nowhere) === 0 && setPoint(cloud, setProject) === 200000, "the point: none where nothing sets it; the committed settings' window, as the point it makes, where they set one");
ok(setPoint({}, setProject) === 237000 && setPoint({ CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: "" }, setProject) === 237000 && setPoint({ CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: "100" }, setProject) === 237000, "without the percentage the point is the documented default, which the kit's window makes about 237,000");
for (const bad of ["80.5", "0", "101", "eighty", "-80", "8e1", "80%"]) ok(setPoint({ CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: bad }, setProject) === 0, `a percentage that is no whole number of 1 to 100 sets no point: ${bad}`);
ok(setPoint({ ...cloud, CLAUDE_CODE_AUTO_COMPACT_WINDOW: "300000" }, setProject) === 0 && setPoint({ ...cloud, CLAUDE_CODE_AUTO_COMPACT_WINDOW: "250k" }, nowhere) === 0, "the variable, which Claude Code reads first and whose point no formula gives, sets none: --condenses carries it");
ok(setPoint({ ...cloud, CLAUDE_CODE_AUTO_COMPACT_WINDOW: "99999" }, setProject) === 200000 && setPoint({ ...cloud, CLAUDE_CODE_AUTO_COMPACT_WINDOW: "auto" }, nowhere) === 0, "a variable Claude Code would not take leaves the settings' point, or none");
ok(variablePoint({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: "280000" }, 257600) === 257600 && variablePoint({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: "280000" }, 0) === 0 && variablePoint({}, 257600) === 0 && variablePoint({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: "auto" }, 257600) === 0, "where the variable is set, the point the session's tool shows is its point; else none");
for (const bad of [{ autoCompactWindow: "auto" }, { autoCompactWindow: 99999 }, { autoCompactWindow: 2.5e5 + 0.5 }, {}, "not JSON"]) {
  settingsAt(setProject, bad);
  ok(setPoint(cloud, setProject) === 0, `settings that set no whole window of 100,000 or more set no point: ${JSON.stringify(bad)}`);
}
const setClone = scratchDir("session-cost-top-");
spawnSync("git", ["init", "-q"], { cwd: setClone, env: { PATH: process.env.PATH, HOME: setClone, GIT_CONFIG_NOSYSTEM: "1" } });
settingsAt(setClone, { autoCompactWindow: 270000 });
fs.mkdirSync(path.join(setClone, "sub"));
ok(setPoint(cloud, path.join(setClone, "sub")) === 200000, "read at git's top level, wherever in the checkout the script runs");
for (const given of ["setup/template/claude-settings.json.tmpl", ".claude/settings.json"]) {
  const window = JSON.parse(fs.readFileSync(fileURLToPath(new URL(`../${given}`, import.meta.url)), "utf8")).autoCompactWindow;
  ok(pointOf(window, 80) === 200000, `${given} sets the window that makes the point "A session condenses and goes on" names, about 200,000 tokens, under the cloud's 80% (#2147, #2159)`, String(window));
}
ok(contextLine(200000, 200000, 200000) === "Context now: 200,000 tokens; the session condenses at about 200,000, as its project sets, and goes on: no hand-over.", "where the project sets a point and the context is within it, the line names it and asks no hand-over");
ok(contextLine(200001, 300000, 200000) === "Context now: 200,001 tokens, past the point of 200,000 its project sets, so its tool does not condense there: hand over at the next passed gate.", "a context past the point set, the tool not condensing there, asks a hand-over, whatever the mark");
settingsAt(setProject, { autoCompactWindow: 270000 });
r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session, ...cloud, cwd: setProject }, "--context");
ok(r.status === 0 && r.stdout === "Context now: 2,001 tokens; the session condenses at about 200,000, as its project sets, and goes on: no hand-over.\n", "as a program, the point the settings' window makes is read and named, not the window", `${r.status} ${r.stdout}`);
r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session, cwd: setProject }, "--context");
ok(r.status === 0 && r.stdout === "Context now: 2,001 tokens; the session condenses at about 237,000, as its project sets, and goes on: no hand-over.\n", "as a program, without the percentage, the documented default's point is named", `${r.status} ${r.stdout}`);
r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session, ...cloud, cwd: setProject }, "--context", "--condenses", "224000");
ok(r.status === 0 && r.stdout === "Context now: 2,001 tokens, under the hand-over mark of 200,000.\n", "as a program, where the session's tool shows it condenses past the point set, --condenses goes before it", `${r.status} ${r.stdout}`);
for (const at of ["200000", "150000"]) {
  r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session, ...cloud, cwd: setProject }, "--context", "--condenses", at);
  ok(r.status === 0 && r.stdout === "Context now: 2,001 tokens; the session condenses at about 200,000, as its project sets, and goes on: no hand-over.\n", `as a program, where the session's tool shows it condenses at ${at}, at or under the point set, the point holds`, `${r.status} ${r.stdout}`);
}
r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session, ...cloud, CLAUDE_CODE_AUTO_COMPACT_WINDOW: "280000", cwd: setProject }, "--context", "--condenses", "257600");
ok(r.status === 0 && r.stdout === "Context now: 2,001 tokens; the session condenses at about 257,600, as its project sets, and goes on: no hand-over.\n", "as a program, with the variable set, the point is the session's own, from --condenses, and the session condenses there and goes on", `${r.status} ${r.stdout}`);
r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session, ...cloud, CLAUDE_CODE_AUTO_COMPACT_WINDOW: "280000", cwd: setProject }, "--context");
ok(r.status === 0 && r.stdout === "Context now: 2,001 tokens, under the hand-over mark of 200,000.\n", "as a program, with the variable set and no --condenses, the mark stands", `${r.status} ${r.stdout}`);

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on the session's cost line`);
process.exitCode = failed ? 1 : 0;
