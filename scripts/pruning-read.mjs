// What a pruning reads from the host (split from pruning.mjs, #888; core-changes/holders.md, "Rules are pruned by their numbers";
// #303): git, the workflows' steps, the entries of scripts/holders/, and through gh the findings, outcomes, failed steps,
// citations, picks, bugs and corrections of the span since the last pruning. pruning.mjs, beside this file, says what each is for and exports the names it exported before the split.
import fs from "node:fs";
import path from "node:path";
import { KINDS, NUMBER } from "./outcomes.mjs";
import { DIRECT } from "./pruning-record.mjs";
import { ROOT } from "./rules.mjs";
import { parseBounded } from "./guards.mjs";
import { dayOf, shallowGap } from "./shallow.mjs";
import { MIB, readOwn } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { installed, notInstalled } from "./packages.mjs";
import { gitExec } from "./git-entry.mjs";
import { readBlobs } from "./blobs.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { currentStep } from "./pruning-questions.mjs";
import { pullNumberOf } from "./pull-number.mjs";
guardProcess();

export const git = (args, cwd = ROOT) => gitExec(args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 });

// How many merged pull requests came under the rule `r` since it joined, read from git at `root`; null where the
// commit that first wrote its lead in bold cannot be found. It throws, with the mend, where the clone is shallow and
// the commit found is no later than its boundary: that commit is then the boundary's own, which holds every line the
// history behind it wrote, so every rule would seem to join there (#1422).
export function joinedIn(r, root = ROOT) {
  let first;
  try {
    first = git(["log", "--reverse", "--format=%cI", "-S", `**${r.lead}`, "HEAD"], root).split("\n").find(Boolean);
    if (!first) return null;
  } catch { return null; }
  const gap = shallowGap(dayOf(first), root, `the day the rule joined (${dayOf(first)})`);
  if (gap) throw new Error(gap);
  try { return git(["log", "--first-parent", "--format=%P%x09%s", `--since=${first}`, "HEAD"], root).split("\n").filter(l => pullNumberOf(l.split("\t").slice(1).join("\t"), l.split("\t")[0]) !== null).length; } catch { return null; }
}

// The day of the core's first commit, from git at `root`, from which the checks' fires counted reach back (#2407); null
// where the clone is shallow, whose first commit is its boundary's, or git cannot say.
export function startOf(root = ROOT) {
  try {
    if (git(["rev-parse", "--is-shallow-repository"], root).trim() !== "false") return null;
    return git(["log", "--max-parents=0", "--format=%cs", "HEAD"], root).split("\n").filter(Boolean).sort()[0] ?? null;
  } catch { return null; }
}

// `joinedIn` for a whole list of rules: { joined: (r) => count or null, gap: () => the first reason a count was refused, or null }.
export function joinedCounter(root = ROOT) {
  let gap = null;
  return { joined: r => { try { return joinedIn(r, root); } catch (e) { gap ??= e.message; return null; } }, gap: () => gap };
}

// A step's identity for a rename: the job and the whole step apart from its name. A second step with the same
// body in that job breaks the chain, as does a missing step. A fire carries no job, so a name duplicated anywhere
// in the workflow, or used again outside its chain, cannot stand for one step.
function follow(yaml, before, seen, ambiguous) {
  const next = new Map(), names = new Set();
  let count = 0;
  for (const [job, j] of Object.entries(yaml.jobs ?? {})) {
    for (const { name, ...body } of j.steps ?? []) {
      if (++count > 5000 || (typeof body.run !== "string" && typeof body.uses !== "string")) return null;
      const key = JSON.stringify([job, body]), prior = before.get(key);
      if (names.has(name) || (seen.has(name) && prior?.name !== name)) ambiguous.add(name);
      names.add(name);
      seen.add(name);
      const chain = prior?.chain ?? new Set();
      chain.add(name);
      next.set(key, next.has(key) || typeof name !== "string" ? null : { name, chain });
    }
  }
  return next;
}

// Git's first-parent changes, newest first, then their blobs in one batch (blobs.mjs, 1 MiB per blob, no NUL).
// At most 4 calls, 10 seconds each. Reject a partial list (1 MiB, 4096 changes) or batch (64 MiB). A deletion,
// link or change of type leaves a gap in that file's history. No path or name from a run is given to git.
function historyAt(root) {
  const ask = (args, ids) => gitExec(["--no-replace-objects", ...args], { cwd: root, timeout: 10000,
    stdio: ["pipe", "pipe", "ignore"], maxBuffer: ids ? 64 * MIB : MIB, input: ids && ids.join("\n") + "\n" });
  try {
    if (ask(["rev-parse", "--is-shallow-repository"]).toString().trim() !== "false") return null;
    const fields = ask(["log", "--first-parent", "--no-renames", "--format=", "--raw", "--no-abbrev", "-z",
      "HEAD", "--", ".github/workflows/"]).toString().split("\0");
    if (fields.pop() !== "" || fields.length % 2 || fields.length > 2 * 4096) return null;
    const files = new Map();
    for (let i = 0; i < fields.length; i += 2) {
      const file = fields[i + 1], versions = files.get(file) ?? [];
      const blob = /^:\d{6} 100(?:644|755) [a-f0-9]{40,64} ([a-f0-9]{40,64}) [AM]$/u.exec(fields[i])?.[1];
      versions.push(blob);
      files.set(file, versions);
    }
    const ids = [...files.values()].flat(), { text } = readBlobs(ids, ask);
    if (!text) return null;
    const sizes = new Map([...text].map(([id, source]) => [id, Buffer.byteLength(source)]));
    if (ids.reduce((n, id) => n + (sizes.get(id) ?? 0), 0) > 64 * MIB) return null;
    return { files, text };
  } catch { return null; }
}

// Only a workflow whose current names miss a key needs its past YAML parsed, once and in full. Limit the text
// parsed across histories too (a revision can reuse a blob), with parseYaml's own 256 K character limit on each.
function formerNames(history, file, text) {
  const versions = history?.files.get(file);
  if (!versions || history.text.get(versions[0]) !== text) return new Map();
  const seen = new Set(), ambiguous = new Set(), former = new Map();
  let last = new Map();
  try {
    for (const id of versions.toReversed()) {
      const source = history.text.get(id);
      if (!source) return new Map();
      last = follow(parseYaml(source), last, seen, ambiguous);
      if (!last) return new Map();
    }
  } catch { return new Map(); }
  for (const row of last.values()) {
    if (!row || ambiguous.has(row.name)) continue;
    for (const old of row.chain) if (old !== row.name && !ambiguous.has(old)) former.set(old, row.name);
  }
  return former;
}

// The workflows' named steps at `root`: { path: [{ name, run, lines, was }] }, read by the core's reader of YAML
// (parse-yaml.mjs), `lines` those each spans (check-cost.mjs's stepLines), `was(old)` whether git proves the step
// had that name. Only the first query loads the history. A workflow it cannot read has no steps, but
// where the YAML package is not installed it throws, with the mend, rather than read every one as having none (#1849).
export async function stepsAt(root = ROOT) {
  if (!installed("yaml")) throw new Error(`no step of any workflow was read: ${notInstalled("yaml")}`);
  const { stepLines } = await import("./check-cost.mjs"), dir = path.join(root, ".github", "workflows"), out = {};
  let history;
  for (const f of fs.readdirSync(dir).filter(x => /\.ya?ml$/u.test(x))) {
    let yaml = {}, text = "";
    try { text = readOwn(path.join(dir, f), { root }); yaml = parseYaml(text); } catch { /* (none read) */ }
    const list = Object.values(yaml.jobs ?? {}).flatMap(j => (Array.isArray(j?.steps) ? j.steps : [])).filter(st => typeof st?.name === "string").map(st => ({ name: st.name, run: st.run ?? "" }));
    const file = `.github/workflows/${f}`, spans = stepLines(text, list);
    let former;
    const renamed = old => {
      if (history === undefined) history = historyAt(root);
      former ??= formerNames(history, file, text);
      return former.get(old);
    };
    out[file] = list.map((st, i) => ({ ...st, lines: spans[i], was: old => renamed(old) === st.name }));
  }
  return out;
}
export const holdersAt = async root => (await import("./holders.mjs")).named(root).json;

// Each rule's findings from `from` on: `findings`, a Map ruleOf-key -> the merged pull requests whose reviews name it on
// a line "Rule:" (review-record.mjs); `inline`, the inline comments read for it; and `merged`, those pull requests.
async function findingsOf({ repo, from, to, owner, gh }) {
  const { pagesOf } = await import("./labels.mjs"), { mergedIn } = await import("./cited.mjs"), { rulesNamed } = await import("./review-record.mjs");
  const numberOf = url => Number(/\/(\d+)$/u.exec(String(url ?? ""))?.[1]), route = r => `repos/${repo}/${r}?since=${from}&sort=created&direction=asc`;
  const issueComments = pagesOf(route("issues/comments"), gh), inline = pagesOf(route("pulls/comments"), gh), out = new Map(), merged = mergedIn(repo, from, to, gh);
  for (const m of merged) {
    const named = rulesNamed(issueComments.filter(c => numberOf(c.issue_url) === m.number), inline.filter(c => numberOf(c.pull_request_url) === m.number), owner);
    for (const rule of named) out.set(rule, (out.get(rule) ?? 0) + 1);
  }
  return { findings: out, inline, merged };
}

// What the three questions of pruning-questions.mjs read beyond the numbers (#2407), from the merged pull requests
// `merged`, the bugs `bugs` and the issues labelled `correction`: `merged`, their count; `picked`, by file, how many
// named it on their line "Read for it:" (reading.mjs's listed, a copy's `core/` read past); `bugs`, by path of `files`
// (the rules' checks and their tests), the numbers of the span's bugs from the owner's account, not closed as not
// planned, that name it in their title or text, so that one naming a check and its test counts once against a rule, as check-cost.mjs's wronglyOf reads them; `rounds`, by rule key,
// the merged pull requests whose review findings named it (findingsOf's), each a round of review at least; and
// `prevented`, by rule key, the corrections of the span from the owner's account, not closed as not planned, whose
// text names it on a line "Rule:".
export async function questionsOf({ repo, from, to, owner, gh, all, files, merged, bugs, findings }) {
  const { listed } = await import("./reading.mjs"), { pagesOf } = await import("./labels.mjs"), { ruleOf, rulesIn } = await import("./review-record.mjs");
  const picked = {};
  for (const m of merged) for (const f of new Set((listed(m.body) ?? []).map(f => f.replace(/^core\//u, "")))) picked[f] = (picked[f] ?? 0) + 1;
  const ours = ownIn({ from, to, owner });
  const keyOf = new Map(all.map(r => [ruleOf(r.key), r.key])), byKey = m => Object.fromEntries([...m].map(([k, n]) => [keyOf.get(k), n]).filter(([k]) => k));
  const named = new Map();
  for (const c of pagesOf(`repos/${repo}/issues?labels=correction&state=all&since=${from}`, gh).filter(ours)) {
    for (const k of new Set(rulesIn(c.body ?? ""))) named.set(k, (named.get(k) ?? 0) + 1);
  }
  return { merged: merged.length, picked, bugs: bugsNaming(bugs.filter(ours), files), rounds: byKey(findings), prevented: byKey(named) };
}

// Whether an issue was filed from `from` to `to` by the owner's account `owner`, no pull request and not closed as not
// planned (floor rule 4; as check-cost.mjs's wronglyOf reads them).
const ownIn = ({ from, to, owner }) => x => x.created_at >= from && x.created_at < to && !x.pull_request && x.state_reason !== "not_planned"
  && String(x.user?.login ?? "").toLowerCase() === owner.toLowerCase();

// For each path of `files`, the numbers of the bugs `filed` that name it in their title or text.
const bugsNaming = (filed, files) => Object.fromEntries(files.map(f => [f, filed.filter(b => `${b.title ?? ""}\n${b.body ?? ""}`.includes(f)).map(b => b.number)]));

// The outcomes' direct measures and the corrections of each kind, from `from` to `to`, as outcomes-read.mjs reads
// them: { direct: { key: count }, corrections: { kind: count } }. Read whole, with no budget: the look's job has one
// for its five minutes, and a reading it cuts short would count what it left unread as none; a pruning runs once in
// two months, in a session.
async function outcomesOf({ repo, from, to, owner, gh }) {
  const { read } = await import("./outcomes-read.mjs"), w = { from: Date.parse(from), to: Date.parse(to) };
  const data = read(repo, w.from, w.to, owner, gh, { calls: Infinity, ms: Infinity });
  const corrections = Object.fromEntries(KINDS.map(k => [k, data.corrections.filter(c => c.kind === k && Date.parse(c.at) >= w.from && Date.parse(c.at) < w.to).length]));
  return { direct: Object.fromEntries(DIRECT.map(m => [m.key, m.of(data, w).n])), corrections };
}

// Every page of a list GitHub gives under `key` (an object's list, as the Actions routes give them), through `gh`.
function pagedOf(route, key, gh) {
  const out = [];
  for (let page = 1; page <= 50; page++) {
    const got = parseBounded(gh(`${route}&per_page=100&page=${page}`) || "{}")[key] ?? [];
    out.push(...got);
    if (got.length < 100) break;
  }
  return out;
}

// The steps that failed on a pull request from `from` to `to`, each "<workflow>#<step's name>": { step: count }, read
// from the jobs of every attempt (filter=all), page by page, of each run that did not succeed (a failure, or one cancelled after a step
// failed, as a newer push cancels one) or was run again, so that no failure a later attempt or push hid is lost; only those of `known` (the core's own steps), so that no name a fork's own workflow gives its
// steps reaches the record.
export const firedOf = span => runsRead(span).fired;

// The same runs read once for the checks' cost too (check-cost.mjs): { fired, ran: { step: { heads, prs, seconds } } },
// for each step of `known` the run read: the heads and the pull requests it failed on, and how long it ran each time
// it passed or failed (a step skipped after a failure ran no time).
export function runsRead({ repo, from, to, gh, known, steps }) {
  const fired = {}, ran = {}, read = x => x.path && Number.isInteger(x.id) && (!["success", "skipped"].includes(x.conclusion) || x.run_attempt > 1);
  for (const run of pagedOf(`repos/${repo}/actions/runs?event=pull_request&created=${from.slice(0, 10)}..${to.slice(0, 10)}`, "workflow_runs", gh).filter(read)) {
    for (const x of pagedOf(`repos/${repo}/actions/runs/${run.id}/jobs?filter=all`, "jobs", gh).flatMap(j => j.steps ?? [])) {
      const key = `${run.path}#${x.name}`, id = known.has(key) ? key : currentStep(steps, key);
      if (known.has(id)) tally(ran[id] ??= { heads: [], prs: [], seconds: [] }, fired, id, run, x);
    }
  }
  return { fired, ran };
}

// One known step `x` of the run `run` added to its counts `r` and to `fired`.
function tally(r, fired, id, run, x) {
  const took = (Date.parse(x.completed_at) - Date.parse(x.started_at)) / 1000;
  if (["success", "failure"].includes(x.conclusion) && took >= 0) r.seconds.push(took);
  if (x.conclusion !== "failure") return;
  fired[id] = (fired[id] ?? 0) + 1;
  const pr = run.pull_requests?.[0]?.number ?? run.head_branch ?? run.head_sha;
  if (run.head_sha && !r.heads.includes(run.head_sha)) r.heads.push(run.head_sha);
  if (pr != null && !r.prs.includes(pr)) r.prs.push(pr);
}

// Each rule's citations from `from`'s month to `to`'s (cited.mjs): { key: count }.
async function citedOf({ repo, from, to, gh, all }) {
  const { texts, count, matchers, after } = await import("./cited.mjs");
  const out = {}, m = matchers(all);
  for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = after(month)) {
    for (const [, s] of count(texts(repo, month, gh).items, m)) for (const [k, x] of s.by) out[k] = (out[k] ?? 0) + x;
  }
  return out;
}

// The counts of `repo` from `from` to `to` (ISO times), through `gh` (labels.mjs's ghApi form): { numbers, direct,
// corrections, fired, cited, checks, merged, picked, bugs, rounds, prevented }, the last five questionsOf's, `bugs` by
// each path of `files`; `checks` each check's cost (check-cost.mjs's costs, from the workflows' `steps`), each rule's number as `numbers` (an entry's) names it: its findings, its check's
// fires (of the steps `stepsOfRule(key)` gives), or the corrections of a kind; the failed steps only of `known`.
export async function counts({ repo, from, to, owner, gh, all, numbers, stepsOfRule, known, steps = {}, files = [] }) {
  const span = { repo, from, to, owner, gh }, { ruleOf } = await import("./review-record.mjs"), cost = await import("./check-cost.mjs"), { pagesOf } = await import("./labels.mjs");
  const { findings, inline, merged } = await findingsOf(span), { direct, corrections } = await outcomesOf(span), { fired, ran } = runsRead({ ...span, known, steps }), cited = await citedOf({ ...span, all });
  const bugs = pagesOf(`repos/${repo}/issues?labels=bug&state=all&since=${from}`, gh);
  const checks = cost.costs({ fired, ran, wrongly: cost.wronglyOf(bugs, { ...span, known, steps }), weak: cost.weakOf(inline, { from, to, steps, known }) });
  const of = {
    findings: key => findings.get(ruleOf(key)) ?? 0,
    "check fires": key => [...new Set(stepsOfRule(key))].reduce((sum, x) => sum + (fired[x] ?? 0), 0),
  };
  const nums = Object.fromEntries(Object.entries(numbers).filter(([, n]) => NUMBER.test(n)).map(([key, n]) => {
    const what = NUMBER.exec(n)[1];
    return [key, of[what] ? of[what](key) : corrections?.[what.slice("correction: ".length)] ?? null];
  }));
  return { numbers: nums, direct, corrections, fired, cited, checks, ...await questionsOf({ ...span, all, files, merged, bugs, findings }) };
}
