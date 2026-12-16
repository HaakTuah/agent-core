// Tests of the session's cost line (session-cost.mjs): what it counts, what it leaves out, that it says nothing where
// it cannot tell, that its own tally keeps the line from dropping when the record loses answers, and how it splits the
// session between its pull requests (#1051). In a scratch folder shaped as Claude Code keeps its records, and scratch
// clones for the branches. Node's own modules and git.
//
//   node tests/session-cost-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BEGUN, branches, context, contextLine, cost, keep, keptIn, line, MARGIN, MARK, markOf, MIN_MARK, NO_BRANCH, ownRecord, pointOf, pullBranch, records, setPoint, split, splitIn, tallyOf, variablePoint } from "../scripts/session-cost.mjs";
import { loadedBy, root, scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const answer = (id, model, usage, gitBranch) => JSON.stringify({ type: "assistant", message: { id, model, usage }, ...(gitBranch === undefined ? {} : { gitBranch }) });
const usage = (i, w, r, o) => ({ input_tokens: i, cache_creation_input_tokens: w, cache_read_input_tokens: r, output_tokens: o });

const own = [answer("a1", "claude-opus-9", usage(10, 100, 1000, 5)), answer("a1", "claude-opus-9", usage(10, 100, 1000, 7)),
  '{"type":"user","message":{"content":"a line about \\"usage\\" that is no answer"}}', "not json at all \"usage\"",
  answer("a2", "claude-opus-9", usage(1, 0, 2000, 3))].join("\n");
const helper = [answer("h1", "claude-haiku-9", usage(2, 20, 0, 1)), answer("h2", "some-other-model", { input_tokens: -5, output_tokens: "many" })].join("\n");
let c = cost([own, helper]);
ok(c.answers === 4 && c.sum.input_tokens === 13 && c.sum.cache_creation_input_tokens === 120 && c.sum.cache_read_input_tokens === 3000 && c.sum.output_tokens === 11,
  "every answer once, by its id, its last count kept; a helper's added; a count that is no whole number above zero left out", JSON.stringify(c));
ok(c.families.join() === "Haiku,Opus", "models by family alone, a model of no known family unnamed", c.families.join());
ok(line(c) === "Session so far: 4 answers (Haiku, Opus); tokens in 13, cache written 120, cache read 3,000, out 11.", "the line", line(c));
ok(line(cost([])) === "" && line(cost(["{}\n"])) === "", "nothing to say where there is no answer");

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
// (run where git has no branch checked out, unless `cwd` gives a clone: the line then gives the session's whole)
const nowhere = scratchDir("session-cost-cwd-");
const run = (env, ...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8", cwd: env.cwd ?? nowhere, env: { PATH: process.env.PATH, GIT_CEILING_DIRECTORIES: path.dirname(nowhere), ...env } });
const whole = (counted) => line(counted, { why: NO_BRANCH });
let r = run({ CLAUDE_CONFIG_DIR: tmp, CLAUDE_CODE_SESSION_ID: session });
ok(r.status === 0 && r.stdout.trim() === whole(c) && !r.stderr, "as a program: the line, and nothing else", `${r.status} ${r.stdout} ${r.stderr}`);
ok(whole(c) === `${line(c)} This pull request: not told apart, so the line gives the session's whole (run on no branch of a pull request's).`, "run on no pull request's branch, the line says it gives the session's whole", whole(c));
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
  const before = fs.readFileSync(tallyOf(tmp, session), "utf8");
  const read = (input, ...extra) => spawnSync(process.execPath, ["core/scripts/session-cost.mjs", "--usage", ...extra],
    { encoding: "utf8", input, cwd: nowhere, env: { CLAUDE_CONFIG_DIR: tmp, CLAUDE_CODE_SESSION_ID: session } });
  const bound = 1 << 20;
  const enough = read(raw.padEnd(bound));
  ok(enough.status === 0 && !enough.stderr && enough.stdout.trim() === "Observed tokens (Codex thread estimate): input unknown, read unknown, written unknown, output unknown, reasoning unknown, total 600." &&
    read(raw).stdout === enough.stdout, "a copied CLI reads a snapshot at the bound without any package, replaying it changes no amount");
  ok([read(raw.padEnd(bound + 1)), read(raw, "--context"), read(""), read("private")].every(result =>
    result.status === 0 && !result.stdout && !result.stderr) && fs.readFileSync(tallyOf(tmp, session), "utf8") === before,
  "oversize, mixed modes, missing input or malformed JSON give no line and never fall back to or update Claude");
}

// A helper's own line (#2463): the one helper whose brief holds the mark, never the session's own record, nor a helper
// that met the mark only later in its work.
const helped = scratchDir("session-cost-helper-"), helpers = path.join(helped, "projects", "-some-folder", session, "subagents");
fs.mkdirSync(helpers, { recursive: true });
const brief = (mark) => `{"isSidechain":true,"type":"user","message":{"content":"Review it, then run the script with --helper ${mark}."}}`;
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

// The tally: what the record loses stays counted, and what it still holds is counted as it stands now.
const lost = cost([answer("a2", "claude-opus-9", usage(1, 0, 2000, 9))], c.all);
ok(lost.answers === 4 && lost.sum.output_tokens === 17 && lost.sum.input_tokens === 13 && lost.families.join() === "Haiku,Opus",
  "an answer the record has lost stays in the count, and one it still holds is counted as it now stands", JSON.stringify(lost.sum));
const junk = keptIn(JSON.stringify({ a1: [1, 2, 3, 4, "Opus"], b: [1, 2, 3, "4", ""], c: [1, 2, 3, -4, ""], d: [1, 2, 3, 4, "Other"], e: [1, 2, 3], f: "x", g: [1.5, 2, 3, 4, ""] }));
const odd = cost([], keptIn('{"__proto__":[9,8,7,6,""],"a1":[1,2,3,4,"Opus"]}'));
ok(odd.answers === 2 && odd.sum.output_tokens === 10 && Object.keys(JSON.parse(JSON.stringify(Object.fromEntries(odd.all)))).length === 2, "an id of any spelling is an id, and nothing more");
ok(junk.size === 1 && junk.get("a1")[4] === "Opus" && keptIn("not json").size === 0 && keptIn("[1]").size === 0 && keptIn("null").size === 0,
  "a tally is read back only where it has the shape the script writes", JSON.stringify([...junk]));
ok(tallyOf(tmp, "../../etc") === null && tallyOf(tmp, undefined) === null && tallyOf(tmp, session) === path.join(tmp, "session-cost", `${session}.json`), "a tally only for a session id of the one shape, in its own folder");

const tally = tallyOf(tmp, session), at = { CLAUDE_CONFIG_DIR: tmp, CLAUDE_CODE_SESSION_ID: session };
const written = JSON.parse(fs.readFileSync(tally, "utf8"));
ok(JSON.stringify(written) === JSON.stringify({ a1: [10, 100, 1000, 7, "Opus"], a2: [1, 0, 2000, 3, "Opus"], h1: [2, 20, 0, 1, "Haiku"], h2: [0, 0, 0, 0, ""], "#pulls": [] }),
  "the tally holds ids, counts, families and the split (none given to a pull request here), and nothing else", JSON.stringify(written));
ok(process.platform === "win32" || (fs.statSync(tally).mode & 0o077) === 0, "the tally is the user's alone to read");
fs.writeFileSync(path.join(project, `${session}.jsonl`), answer("a2", "claude-opus-9", usage(1, 0, 2000, 3)));
fs.rmSync(path.join(project, session), { recursive: true });
r = run(at);
ok(r.stdout.trim() === whole(c), "a record that lost answers: the line does not drop", r.stdout);
fs.appendFileSync(path.join(project, `${session}.jsonl`), `\n${answer("a3", "claude-sonnet-9", usage(5, 0, 0, 2))}`);
r = run(at);
ok(r.stdout.trim() === "Session so far: 5 answers (Haiku, Opus, Sonnet); tokens in 18, cache written 120, cache read 3,000, out 13. This pull request: not told apart, so the line gives the session's whole (run on no branch of a pull request's).", "a new answer after the loss: the line rises from where it stood", r.stdout);
fs.rmSync(path.join(project, `${session}.jsonl`));
r = run(at);
ok(/^Session so far: 5 answers/.test(r.stdout), "no record left and a tally: the tally's line", r.stdout);
fs.writeFileSync(tally, "{ not a tally");
fs.writeFileSync(path.join(project, `${session}.jsonl`), own);
r = run(at);
ok(r.stdout.trim() === "Session so far: 2 answers (Opus); tokens in 11, cache written 100, cache read 3,000, out 10. This pull request: not told apart, so the line gives the session's whole (run on no branch of a pull request's)." && Object.keys(JSON.parse(fs.readFileSync(tally, "utf8"))).length === 3,
  "a tally that cannot be read: the record's line, and a tally written anew", r.stdout);
const old = path.join(tmp, "session-cost", `${other}.json`), fresh = path.join(tmp, "session-cost", "22222222-2222-3333-4444-555555555555.json");
fs.writeFileSync(old, "{}"); fs.writeFileSync(fresh, "{}");
fs.utimesSync(old, new Date(Date.now() - 91 * 86400000), new Date(Date.now() - 91 * 86400000));
keep(tally, c.all);
ok(!fs.existsSync(old) && fs.existsSync(fresh) && fs.existsSync(tally) && fs.readdirSync(path.dirname(tally)).every((name) => name.endsWith(".json")), "a tally no run has touched for 90 days goes, a newer one stays, and no part of a write is left");
const blocked = path.join(tmp, "blocked");
fs.mkdirSync(path.join(blocked, "projects", "-f"), { recursive: true });
fs.writeFileSync(path.join(blocked, "projects", "-f", `${session}.jsonl`), own);
fs.writeFileSync(path.join(blocked, "session-cost"), "a file where the tallies' folder would be");
r = run({ CLAUDE_CONFIG_DIR: blocked, CLAUDE_CODE_SESSION_ID: session });
ok(r.status === 0 && /^Session so far: 2 answers/.test(r.stdout) && !r.stderr, "where the tally cannot be written, the line all the same, and no word of it", `${r.status} ${r.stdout} ${r.stderr}`);

// The split (#1051): each pull request's own share, beside the session's whole.
const made = new Map();
const three = cost([[answer("p1", "claude-opus-9", usage(1, 10, 100, 1), "main"), answer("p2", "claude-opus-9", usage(2, 20, 200, 2), "lane-a")].join("\n")], new Map(), made);
ok(made.get("p1") === "main" && made.get("p2") === "lane-a" && !made.has("a1"), "the record's branch of each answer is read where it names one");
ok(pullBranch("lane-a") === "lane-a" && pullBranch("main") === "" && pullBranch("HEAD") === "" && pullBranch("") === "" && pullBranch(undefined) === "" && pullBranch("trunk", "trunk") === "" && pullBranch("main", "trunk") === "main",
  "a pull request's branch is any but the default one and a detached head");
let s1 = split(three.all, splitIn(""), made, "lane-a");
ok(!s1.own.why && s1.own.answers === 2 && s1.own.sum.output_tokens === 3 && JSON.stringify([...s1.pulls]) === '[["lane-a",["p1","p2"]]]', "the first pull request takes what came before its line too", JSON.stringify([...s1.pulls]));
const more = cost([answer("p3", "claude-sonnet-9", usage(3, 30, 300, 3), "lane-b"), answer("p4", "claude-opus-9", usage(4, 40, 400, 4), "lane-a"), answer("p5", "claude-sonnet-9", usage(5, 0, 0, 5), "HEAD")].join("\n").split("\n"), three.all, made);
const kept1 = splitIn(JSON.stringify({ ...Object.fromEntries(three.all), "#pulls": [...s1.pulls] }));
let s2 = split(more.all, kept1, made, "lane-b");
ok(s2.own.answers === 2 && s2.own.sum.output_tokens === 8 && s2.own.families.join() === "Sonnet" && JSON.stringify([...s2.pulls]) === '[["lane-a",["p1","p2","p4"]],["lane-b",["p3","p5"]]]',
  "the next takes what came since, save what the record says was made on another pull request's branch, which goes to that one", JSON.stringify([...s2.pulls]));
ok(line(more, s2.own) === `${line(more)} This pull request: 2 answers (Sonnet); tokens in 8, cache written 30, cache read 300, out 8.`, "the line gives the pull request's share after the session's whole", line(more, s2.own));
const early = new Map([["e1", "claude/start-x"], ["e2", "claude/start-x"], ["e3", "fix-1"]]);
const earlyAll = new Map([["e1", [1, 0, 0, 1, ""]], ["e2", [1, 0, 0, 1, ""]], ["e3", [1, 0, 0, 1, ""]]]);
ok(split(earlyAll, splitIn(""), early, "fix-1").own.answers === 3, "work on a branch that never printed a line goes to the pull request whose line follows it");
const again = split(more.all, kept1, made, "lane-a");
ok(again.own.answers === 5 && again.own.sum.output_tokens === 15, "run again for a pull request, its share is all given to it so far, what came since on a branch with no line of its own included");
ok(split(more.all, kept1, made, "main").own.why === NO_BRANCH && split(more.all, kept1, made, "").own.why === NO_BRANCH && JSON.stringify([...split(more.all, kept1, made, "").pulls]) === '[["lane-a",["p1","p2","p4"]]]',
  "run on no pull request's branch it gives the whole, and keeps what it cannot place for the next line");
const begun = splitIn(JSON.stringify(Object.fromEntries(three.all)));
ok(begun.whole && split(more.all, begun, made, "lane-b").own.why === BEGUN && !splitIn("").whole && !splitIn(JSON.stringify({ "#pulls": [] })).whole && splitIn(JSON.stringify({ "#pulls": [], "#whole": true })).whole,
  "a tally that holds answers and no split was begun before the split: the line gives the whole for the rest of the session");
const odd2 = splitIn(JSON.stringify({ "#pulls": [["x", ["a", 5, null]], ["", ["b"]], ["y"], "z", [7, ["c"]]] }));
ok(JSON.stringify([...odd2.pulls]) === '[["x",["a"]]]' && splitIn("not json").pulls.size === 0 && splitIn("[1]").pulls.size === 0,
  "a split is read back only where it has the shape the script writes", JSON.stringify([...odd2.pulls]));
ok(keptIn(JSON.stringify({ "#pulls": [1, 2, 3, 4, ""], a1: [1, 2, 3, 4, "Opus"] })).size === 1 && cost([answer("#pulls", "claude-opus-9", usage(1, 1, 1, 1))]).answers === 0,
  "an id that begins with # is no answer: the split's keys are never read as one");

const odd3 = new Map();
cost([JSON.stringify({ gitBranch: 5, message: { id: "g1", usage: usage(1, 1, 1, 1) } })], new Map(), odd3);
ok(!odd3.has("g1") && pullBranch(5) === "" && !splitIn("{}").whole && !splitIn("null").whole && splitIn('"x"').pulls.size === 0
  && splitIn(JSON.stringify({ "#pulls": [["w", ["a"], 1]] })).pulls.size === 0, "a branch that is no text is none, and a tally of no answers is no tally begun before the split");
const gone = split(three.all, { pulls: new Map([["lane-a", ["gone", "p1"]]]), whole: false }, made, "lane-a");
ok(gone.own.answers === 2 && gone.own.sum.output_tokens === 3, "an id the split names that the counts no longer hold adds nothing to the share", JSON.stringify(gone.own));
ok(line(three, { answers: 1, sum: usage(1, 2, 3, 4), families: [] }) === `${line(three)} This pull request: 1 answers; tokens in 1, cache written 2, cache read 3, out 4.`, "a share of no known family names none");
const keptFile = path.join(tmp, "kept", "t.json");
keep(keptFile, three.all, Date.now(), { pulls: new Map([["lane-a", ["p1"]]]), whole: true });
ok(JSON.stringify(JSON.parse(fs.readFileSync(keptFile, "utf8"))) === JSON.stringify({ ...Object.fromEntries(three.all), "#pulls": [["lane-a", ["p1"]]], "#whole": true })
  && splitIn(fs.readFileSync(keptFile, "utf8")).whole && keptIn(fs.readFileSync(keptFile, "utf8")).size === 2, "the tally keeps the split and its mark, and both are read back");

const clone = scratchDir("session-cost-clone-");
const git = (...args) => spawnSync("git", args, { cwd: clone, encoding: "utf8", env: { PATH: process.env.PATH, GIT_CEILING_DIRECTORIES: path.dirname(clone), HOME: clone, GIT_CONFIG_NOSYSTEM: "1" } });
git("init", "-q", "-b", "lane-a");
ok(JSON.stringify(branches(clone)) === '{"branch":"lane-a","base":"main"}' && JSON.stringify(branches(nowhere)) === '{"branch":"","base":"main"}', "the branch checked out, and main for the default where origin names none", JSON.stringify(branches(clone)));
git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/trunk");
ok(branches(clone).base === "trunk", "the default branch is the one origin names", JSON.stringify(branches(clone)));
git("update-ref", "-d", "--no-deref", "refs/remotes/origin/HEAD");
const splitHome = path.join(tmp, "split"), splitProject = path.join(splitHome, "projects", "-f");
fs.mkdirSync(splitProject, { recursive: true });
fs.writeFileSync(path.join(splitProject, `${session}.jsonl`), answer("q1", "claude-opus-9", usage(1, 2, 3, 4), "lane-a"));
r = run({ CLAUDE_CONFIG_DIR: splitHome, CLAUDE_CODE_SESSION_ID: session, cwd: clone });
ok(r.status === 0 && r.stdout.trim() === "Session so far: 1 answers (Opus); tokens in 1, cache written 2, cache read 3, out 4. This pull request: 1 answers (Opus); tokens in 1, cache written 2, cache read 3, out 4.", "as a program on a pull request's branch: its share", r.stdout);
fs.appendFileSync(path.join(splitProject, `${session}.jsonl`), `\n${answer("q2", "claude-opus-9", usage(10, 20, 30, 40), "lane-a")}`);
git("symbolic-ref", "HEAD", "refs/heads/lane-b");
r = run({ CLAUDE_CONFIG_DIR: splitHome, CLAUDE_CODE_SESSION_ID: session, cwd: clone });
ok(r.stdout.trim().endsWith("This pull request: 0 answers; tokens in 0, cache written 0, cache read 0, out 0.") && r.stdout.startsWith("Session so far: 2 answers"), "the next pull request's line leaves out what was made on the first one's branch", r.stdout);
fs.appendFileSync(path.join(splitProject, `${session}.jsonl`), `\n${answer("q3", "claude-opus-9", usage(5, 5, 5, 5))}`);
r = run({ CLAUDE_CONFIG_DIR: splitHome, CLAUDE_CODE_SESSION_ID: session, cwd: clone });
ok(r.stdout.trim().endsWith("This pull request: 1 answers (Opus); tokens in 5, cache written 5, cache read 5, out 5."), "and takes what the record places on no branch", r.stdout);
ok(JSON.stringify(JSON.parse(fs.readFileSync(tallyOf(splitHome, session), "utf8"))["#pulls"]) === '[["lane-a",["q1","q2"]],["lane-b",["q3"]]]', "the tally keeps which pull request took which answer");

ok(context(own) === 2001 && context(helper.split("\n")[0]) === 22 && context("") === 0, "the context: the newest answer's input, cache written and cache read; none, 0", `${context(own)}`);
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
