// #534 and #515. Historical estimates, coverage and the move cap, using local Git fixtures.
import { execFileSync } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { line } from "../scripts/session-cost.mjs";
import { ghStandIn, scratchDir, tally } from "../scripts/scratch-core.mjs";
import { mended } from "../scripts/mend.mjs";
import { CAP_DAYS, mergedPulls, EVERY, REPO, cap, classify, pullsOf, sumOf, summed, sums, rulesFor, defaultRef, median, priced, print, reading, readings, table, taskReader, weekOf } from "../scripts/core-cost.mjs";
import { SHOWN_LEAD, shownSince } from "../scripts/review-record.mjs";
import { dayOf, shallowGap } from "../scripts/shallow.mjs";
import { CORE } from "../scripts/core-address.mjs";

const { ok, done } = tally();
const rules = ["AGENTS.md", "CLAUDE.md", "SECURITY.md", "core-manifest.md", "docs/threat-model.md"];

ok(classify("sync/core", ["core/floor/security.md", "core-manifest.md", ".github/workflows/core.yml"], rules) === "sync", "the copy, the manifest and a workflow: a sync");
ok(classify("x", ["core-manifest.md", ".github/workflows/core.yml"], rules) === "upkeep", "with nothing of the copy changed it is no sync, but upkeep");
ok(classify("x", ["core/a.md", "AGENTS.md"], rules) === "upkeep" && classify("x", [".claude/settings.json", ".github/dependabot.yml", "docs/threat-model.md"], rules) === "upkeep", "the copy with a rule file, or settings, Dependabot's config and a rule file: upkeep");
ok(classify("x", ["core/a.md", "src/game.js"], rules) === "own" && classify("x", ["docs/design.md"], rules) === "own" && classify("x", ["corerules.md"], rules) === "own" && classify("x", [".github-notes.md"], rules) === "own", "anything of the project's own makes it the project's own work, and a name that only begins like a folder's is not in it");
ok(classify("dependabot/npm_and_yarn/tools/x-1.2.3", ["tools/package-lock.json"], rules) === "update" && classify("x/dependabot/y", ["tools/package-lock.json"], rules) === "own", "a branch of Dependabot's own is an update");
ok(rulesFor(CORE, () => { throw new Error("read"); }) === EVERY && classify("x", ["scripts/a.mjs", "modules/b.md"], EVERY) === "upkeep" && classify("x", ["scripts/a.mjs"], EVERY, true) === "upkeep"
  && rulesFor("some-one/x", () => rules) === rules, "in the core's own repository every file is a rule file, and nowhere else is the list read from its own SECURITY.md");
ok(classify("x", [], rules) === "own", "a merge that changed nothing is not counted as the core's");
ok(classify("dependabot/npm_and_yarn/x-1.2.3", ["tools/package-lock.json"], rules, false) === "own" && classify("dependabot/x", ["core/a.md", "core-manifest.md"], rules, false) === "sync", "a fork's branch of that name is no update of Dependabot's: it counts by what it changed");
ok(REPO.test("some-one/a.project_x") && REPO.test("some_managed/x") && REPO.test("some-org/.github") && !REPO.test("../..") && !REPO.test("./x") && !REPO.test("some-one/..") && !REPO.test("some.one/x") && !REPO.test("a/b/c") && !REPO.test("a/b?x=1") && !REPO.test("a /b"), "a repository's name is an account and a name, never a path out of its route");

ok(weekOf("2026-11-09T00:00:00Z") === "2026-11-09" && weekOf("2026-11-15T23:59:59Z") === "2026-11-09" && weekOf("2026-11-16T00:00:00+00:00") === "2026-11-16" && weekOf("2026-11-13T01:30:00+02:00") === "2026-11-09", "a week runs from Monday to Sunday, in UTC");

ok(dayOf("2026-11-09T00:30:00+02:00") === "2026-11-08" && dayOf("2026-11-08T23:30:00-02:00") === "2026-11-09" && dayOf("2026-11-09T12:00:00Z") === "2026-11-09", "a day is UTC's too, whatever offset the moment was written with, so the split and the weeks agree");
ok(defaultRef(() => true) === "refs/remotes/origin/HEAD" && defaultRef(n => n !== "refs/remotes/origin/HEAD") === "refs/remotes/origin/main" && defaultRef(n => n === "refs/heads/main") === "refs/heads/main" && defaultRef(() => false) === null, "the merges read are the default branch's, origin's first, and never the branch checked out");

const sample = line({ answers: 1234, sum: { input_tokens: 7, cache_creation_input_tokens: 2000000, cache_read_input_tokens: 30000000, output_tokens: 456789 }, families: ["Opus", "Sonnet"] });
const share = sample + " This pull request: 300 answers (Sonnet); tokens in 2, cache written 100, cache read 1,000, out 50.";
ok(JSON.stringify(reading(`The change.\n\n${sample}\n\nmore`)) === JSON.stringify({ answers: 1234, input: 7, written: 2000000, read: 30000000, out: 456789, families: "Opus, Sonnet", own: null }), "the helper line round trips without an allocation");
ok(JSON.stringify(reading(share + "\n")?.own) === JSON.stringify({ answers: 300, input: 2, written: 100, read: 1000, out: 50, families: "Sonnet" }) && reading(share).answers === 1234, "the session total and its stated share are distinct");
ok(reading(sample + " This pull request: not told apart, so the line gives the session's whole (run on no branch).").own === null, "an unknown share stays unknown");
ok(reading("no line here") === null && reading(`> ${sample}`) === null && reading(null) === null, "a description without the line at a line's start gives none");

const repo = "some/project";
const link = "https://claude.ai/code/session_a";
const body = n => `Session so far: ${n} answers (Opus); tokens in 1, cache written ${n * 10}, cache read ${n * 100}, out ${n * 5}.`;
const scoped = [body(100), body(150), body(160)];
const stated = scoped.with(1, body(150) + " This pull request: 30 answers; tokens in 1, cache written 300, cache read 3,000, out 90.");
const pages = lines => readings(lines.map((l, i) => [i + 1, repo, l + "\n" + link]), repo, 1);
const seen = new Set(), took = priced(pages(scoped), seen);
ok(took.size === 0 && seen.size === 3, "a rise of 50 can include 20 answers on another PR, and even the next 10 have no owner");
const shares = priced(pages(stated).reverse());
ok(shares.size === 1 && shares.get(2)?.answers === 30 && shares.get(2)?.out === 90 && shares.get(2)?.into === 3301,
  "only the stated 30 count, independent of page order and without starting a new series");
ok(priced(readings([[1, repo, share]], repo, 1)).get(1)?.answers === 300, "an explicit share needs no session link");
ok(!priced(pages([body(100), "", body(180), body(200), body(150), body(150)])).size, "gaps, rises, drops and repeated totals are all unallocated");
const invalid = [share.replace("300 answers", "0 answers"), share.replace("300 answers", "99999999999999999999 answers"),
  share.replace("300 answers", "1235 answers"), share.replace("out 50", "out 456790"), share + "\n" + sample];
ok(reading(share.replace("1,000", "1,,0"))?.own === null && !reading(share.replace("2,000,000", "9007199254740991")), "invalid grouping and an unsafe input sum are rejected");
ok(invalid.every(l => !priced(pages([body(1), l])).size), "empty, unsafe, impossible or conflicting shares never fall back to a session rise");
const full = body(1) + body(1).replace("Session so far:", " This pull request:");
ok(priced(pages([full])).get(1)?.out === 5 && !priced(pages([full.replace(/5\.$/u, "4.")])).size,
  "claiming every answer requires matching token counts");
const split = body(3).replace("(Opus)", "(Opus, Sonnet)") + body(2).replace("Session so far:", " This pull request:");
const unfittable = split.replace("(Opus, Sonnet)", "(Haiku, Opus, Sonnet)");
ok(priced(pages([split])).get(1)?.answers === 2 && reading(unfittable)?.answers === 3 && !priced(pages([unfittable])).size,
  "every named family absent from the share needs an answer outside it, and the session reading still gives coverage");
ok(!priced(pages([split.replace("2 answers (Opus)", "1 answers (Opus, Sonnet)")])).size
  && !priced(pages([split.replace("(Opus, Sonnet)", "(Opus, Opus)")])).size
  && reading(split.replace("3 answers (Opus, Sonnet)", "1 answers (Opus, Sonnet)")) === null,
  "each named family needs an answer and a family is listed only once");
const tookOf = new Map([[1, { answers: 10, out: 100, into: 1000 }], [2, { answers: 20, out: 200, into: 2000 }], [3, { answers: 40, out: 400, into: 4000 }]]);
const capOf = cap([{ number: 1, when: "2026-10-01T10:00:00Z" }, { number: 2, when: "2026-11-03T10:00:01Z" }, { number: 3, when: "2026-11-17T10:00:00Z" }, { number: 4, when: "2026-11-16T09:00:00Z" }], tookOf);
ok(CAP_DAYS === 14 && capOf.answers === 60 && capOf.out === 600 && capOf.into === 6000 && capOf.priced === 2 && capOf.of === 3 && capOf.from === "2026-11-03" && capOf.to === "2026-11-17",
  "the cap sums what the pull requests merged in the 14 days up to the newest merge took, one not priced counted and adding nothing, one older left out", JSON.stringify(capOf));
ok(cap([], tookOf) === null && sumOf(tookOf, [1, 3, 9]).answers === 50 && sumOf(tookOf, [1, 3, 9]).priced === 2 && sumOf(tookOf, []).of === 0, "with no merge there is no cap, and a move's own pull requests are summed by their numbers");
ok(summed("x", sumOf(tookOf, [2, 3])) === "x: 60 answers, 600 output tokens, 6,000 tokens carried in, from 2 of 2 pull requests priced (historical estimates).", "a sum is said in one line");
ok(sumOf(new Map([[1, { answers: 3, out: null, into: 5 }]]), [1]).priced === 0, "a missing count is unknown");
const refused = [];
ok(pullsOf(["--cap"], m => refused.push(m)) === null && pullsOf(["--pulls", "3,15"], m => refused.push(m)).join() === "3,15" && !refused.length, "--pulls names pull requests by their numbers, and with none given there are none");
pullsOf(["--pulls", "3;rm"], m => refused.push(m)); pullsOf(["--pulls"], m => refused.push(m));
ok(refused.length === 2 && refused.every(m => m.startsWith("--pulls takes the numbers")), "anything else after --pulls is refused", refused.join("\n"));
const both = sums([{ number: 2, when: "2026-11-10T00:00:00Z" }, { number: 3, when: "2026-11-17T00:00:00Z" }], tookOf, true, [1]).split("\n");
ok(both.length === 2 && both[0].startsWith("The cap of a move (core/tasks/moves.md), what the pull requests merged from 2026-11-03 to 2026-11-17 took: 60 answers") && both[1].startsWith("What pull requests #1 took: 10 answers")
  && sums([], tookOf, false, null) === "", "--cap and --pulls each print their line, and neither asked prints nothing", both.join("\n"));
// what gh gives of each pull request: only the repository's own count, a fork's is as if it were not there
const own = [[3, "Some/Project", share]];
for (const from of ["outsider/project", null, ""]) {
  const kept = readings([...own, [2, from, share], [1, repo, share]], repo, 2);
  ok(kept.length === 1 && priced(kept).get(3)?.answers === 300, "a fork, a missing source and earlier pulls add no shares");
}
ok(median([3, 1, 2]) === 2 && median([4, 1, 3, 2]) === 2.5 && median([]) === null, "the median");

const dates = [1, 2, 3].map(number => ({ number, when: "2026-11-10T10:00:00Z" }));
ok(sums(dates, took, true, [1, 2, 3]).split("\n").every(l => l.includes("unknown, 0 of 3")), "session deltas cannot set a move cap or its spending");
ok(sums(dates, shares, true, [2, 3]).split("\n").every(l => l.includes("30 answers") && l.includes("incomplete")), "a partial estimate cannot establish spare budget");
const merged = [
  { number: 1, when: "2026-11-03T10:00:00Z", kind: "own", lines: 100, took: null },
  { number: 2, when: "2026-11-10T10:00:00Z", kind: "own", lines: 40, took: { answers: 30, out: 3000 } },
  { number: 3, when: "2026-11-10T11:00:00Z", kind: "sync", lines: 0, took: { answers: 80, out: 9000 } },
  { number: 4, when: "2026-11-11T11:00:00Z", kind: "upkeep", lines: 0, took: null },
  { number: 5, when: "2026-11-12T11:00:00Z", kind: "update", lines: 0, took: { answers: 5, out: 50 } },
];
const week = m => `week of ${weekOf(m.when)}`;
const tasks = merges => JSON.stringify({ version: 1, repo, merges });
const history = merged.map(m => ({ ...m, sha: String(m.number).repeat(40) }));
const decisions = history.map(({ number, sha }) => ({ number, sha, task: 100 + number,
  purpose: ["product", "product", "sync", "upkeep", "update"][number - 1] }));
const rows = table(history, week, taskReader(repo, tasks(decisions)));
ok(rows.length === 2 && rows[0].key === "week of 2026-11-02" && rows[1].all === 4 && rows[1].own === 1 && rows[1].sync === 1 && rows[1].upkeep === 1 && rows[1].update === 1 && rows[1].lines === 40 && rows[1].unpriced === 1, "the weeks in order, each with its counts");
const text = print(rows, true).split("\n");
ok(text.length === 3 && /\b50%/.test(text[2]) && /\b0%/.test(text[1]) && text[2].includes("30 (of 1)") && text[2].includes("80 (of 1)") && text[2].includes("3 of 4"), "the table: the core's share is its syncs and upkeep of all merged, and each median says of how many", text.join("\n     "));
ok(!print(rows, false).includes("answers"), "without --cost the table says nothing of cost");
const absent = table(history, week);
ok([absent, rows].every(set => /30 \(of 3\) +3,000/u.test(print(set, true).split("\n")[2])),
  "all priced merges contribute to both historical medians whether or not the purpose is known");
ok(absent[1].tasks?.unknown === 4 && !absent[1].took.own.length && !absent[1].took.core.length &&
  !print(absent, true).includes("%") && print(absent, true).includes("3 of 4"),
  "the same prices without originating tasks give coverage but neither purpose medians nor a share");
const recast = table(history, week, taskReader(repo.toUpperCase(), tasks([
  { ...decisions[1], purpose: "upkeep" }, { ...decisions[2], purpose: "mixed" },
  { ...decisions[3], sha: "f".repeat(40) }, { ...decisions[4], purpose: "product" },
])));
ok(recast[1].tasks?.mixed === 1 && recast[1].tasks.unknown === 1 && recast[1].tasks.product === 1 &&
  recast[1].took.own[0]?.answers === 5 && recast[1].took.core.length === 1 && recast[1].took.core[0].answers === 30 &&
  !print(recast, true).includes("%"), "mixed tasks and stale SHAs leave the share unknown, with prices grouped only by exact task evidence");
// #2043. The licence adjustment, requested sync and setup all came from the decision on PR 15.
const direct = [16, 15, 17].map((number, i) => ({ number, sha: "bac"[i].repeat(40),
  pr: 15, purpose: number === 15 ? "sync" : "upkeep" }));
const fromPR = taskReader(repo, tasks(direct));
const changes = direct.map(({ number, sha }) => ({ number, sha, kind: "own", lines: 1 }));
const byPR = table(changes, () => "Nov", fromPR);
ok(byPR[0].own === 3 && byPR[0].tasks.sync === 1 && byPR[0].tasks.upkeep === 2 && print(byPR, false).includes("100%"),
  "three merges can have distinct purposes from a single PR decision without a separate issue");
ok(fromPR({ ...changes[1], sha: changes[0].sha }) === "unknown" && fromPR({ ...changes[1], number: 18 }) === "unknown",
  "the originating PR alone cannot match a stale merge or a missing decision");
const first = decisions[0], badRow = props => tasks([{ ...first, ...props }]);
const directRow = pr => badRow({ task: undefined, pr });
for (const order of [history, history.toReversed()]) {
  let grouped = false, conflict = false;
  try { table(order, m => { grouped = true; return week(m); }, taskReader(repo, badRow({ task: 5 }))); }
  catch (e) { conflict = e.message.includes("Mend:") && !e.message.includes(repo); }
  const valid = table(order, week, taskReader(repo, directRow(5)));
  ok(!grouped && conflict && valid[0].tasks.product === 1 && valid[1].tasks.unknown === 4,
    "a PR in another week with no decision can be an originating PR but never an issue, in either order");
}
ok(taskReader(repo, directRow(1))(history[0]) === "product" && taskReader(repo, badRow({ task: 5 }))(history[0]) === "product",
  "a product change may originate on the PR itself or in a separate issue");
const one = taskReader(repo, tasks([first, first]));
ok(one(history[0]) === "product" && one({ ...history[0], number: 2 }) === "unknown" &&
  one({ ...history[0], sha: null }) === "unknown" && one({ ...history[0], sha: "a".repeat(40) }) === "unknown",
  "a repeated identical decision joins once, only to the same pull request and merge");
const bad = ["", null, [], "[]", "{", tasks([]).replace('"version":1', '"version":2'), tasks([]).replace(repo, "other/repo"),
  badRow({ pr: 15 }), directRow(0), directRow("15"), directRow(null), directRow(1e17),
  directRow(15).replace('"pr":15', '"pr":15.0000000000000001'), tasks([...direct, { ...direct[1], pr: 16 }]),
  tasks([direct[0], { ...first, task: 15 }]), tasks([{ ...first, task: 16 }, direct[0]]),
  tasks([]).replace(repo, "../some"), tasks([]).replace(repo, "a/" + "b".repeat(139)),
  tasks([]).replace('"version":1', '"version":2,"version":1'), tasks([null]), tasks([first, { ...first, number: 2 }]),
  tasks([first, { ...first, task: 102 }]), tasks([first, { ...first, sha: "a".repeat(40) }]),
  tasks([]).padEnd((1 << 20) + 1), tasks(Array(5001).fill(first)), tasks([first, { ...first, purpose: "mixed" }]),
  badRow({ purpose: "<b>product</b>" }), badRow({ purpose: "__proto__" }), badRow({ purpose: null }), badRow({ purpose: ["product"] }),
  badRow({ sha: first.sha.slice(1) }), badRow({ task: undefined }), badRow({ task: -1 }), badRow({ task: "1" }),
  badRow({ task: 1e17 }), badRow({ number: 0 }), badRow({ number: "1" }), badRow({ number: 1, task: 1 }),
  badRow({ note: "extra" }), badRow({}).replace('"task":101', '"task":101.0000000000000001')];
ok(bad.every(input => {
  try { taskReader(repo, input); return false; }
  catch (e) { return e.message.includes("Mend:") && !e.message.includes("other/repo"); }
}), "refuse malformed, excessive, conflicting or foreign task records as a whole with a fixed mend");

// A shallow clone holds only the merges after its boundary: a reader says so, with its mend, never counts a part as the whole (#1027).
{
  const dir = scratchDir("shallow-"), here = process.cwd();
  const run = (cwd, ...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  try {
    const src = join(dir, "src");
    run(dir, "init", "-q", "-b", "main", src);
    run(src, "commit", "-q", "--allow-empty", "-m", "root");
    for (const [n, day] of [[1, "2026-11-01"], [2, "2026-11-05"], [3, "2026-11-10"], [4, "2026-11-15"]]) {
      const env = { ...process.env, GIT_COMMITTER_DATE: `${day}T12:00:00Z`, GIT_AUTHOR_DATE: `${day}T12:00:00Z` }, ident = ["-c", "user.name=t", "-c", "user.email=t@example.invalid"];
      const dated = (...args) => execFileSync("git", [...ident, ...args], { cwd: src, env, stdio: "ignore" });
      dated("switch", "-q", "-c", `b${n}`); dated("commit", "-q", "--allow-empty", "-m", `work ${n}`); dated("switch", "-q", "main");
      dated("merge", "-q", "--no-ff", `b${n}`, "-m", `Merge pull request #${n} from o/b${n}`);
    }
    execFileSync("git", ["clone", "-q", "--", `file://${src}`, "full"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
    process.chdir(join(dir, "full"));
    execFileSync("git", ["clone", "-q", "--depth", "2", "--", `file://${src}`, "shallow"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
    ok(shallowGap() === null && mergedPulls([]).merged.length === 4, "a full clone is read whole, with no word of a gap");
    process.chdir(join(dir, "shallow"));
    const gap = shallowGap(), early = shallowGap("2026-11-02"), late = shallowGap("2026-11-16");
    ok(typeof gap === "string" && mended(`FAIL: ${gap}`) && gap.includes("git fetch --unshallow"), "a shallow clone read whole says it could not read every merge, and its mend", gap);
    ok(typeof early === "string" && early.includes("--since 2026-11-02") && late === null, "a --since before the boundary says so, one after it is read", `${early} / ${late}`);
    let thrown = "";
    try { mergedPulls([]); } catch (e) { thrown = e.message; }
    ok(thrown === gap, "mergedPulls throws it rather than count the merges the clone holds as all of them", thrown);
  } finally { process.chdir(here); }
}

// A squash-merged pull request is one commit on the first-parent line, its subject ending (#N) (#1927): counted as a merge is.
{
  const dir = scratchDir("squash-"), here = process.cwd(), was = process.env.GITHUB_REPOSITORY, noted = console.error;
  const ident = ["-c", "user.name=t", "-c", "user.email=t@example.invalid"];
  const run = (...args) => execFileSync("git", [...ident, ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const dated = (day, email, ...args) => execFileSync("git", [...ident, ...args], { cwd: dir, env: { ...process.env, GIT_COMMITTER_DATE: `${day}T12:00:00Z`, GIT_AUTHOR_DATE: `${day}T12:00:00Z`, GIT_AUTHOR_EMAIL: email }, stdio: "ignore" });
  const commit = (day, subject, files, email = "t@example.invalid") => {
    for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
    run("add", "-A");
    dated(day, email, "commit", "-q", "-m", subject);
  };
  const bot = "49699333+dependabot[bot]@users.noreply.github.com";
  try {
    run("init", "-q", "-b", "main");
    commit("2026-11-01", "Initial (#1)", { "README.md": "x\n" }); // (a commit of no parent: a root commit is no pull request)
    commit("2026-11-02", "Own work (#5)", { "src/a.js": "1\n2\n3\n" });
    commit("2026-11-03", "Take the core (#6)", { "core/a.md": "x\n", "core-manifest.md": "x\n" });
    commit("2026-11-04", "Bump x from 1 to 2 in /tools (#7)", { "tools/package-lock.json": "x\n" }, bot);
    commit("2026-11-05", "Bump x from 2 to 3 in /tools (#8)", { "tools/package-lock.json": "y\n" });
    commit("2026-11-06", "Fix (#9) properly", { "src/b.js": "1\n" });
    commit("2026-11-07", "Fix a thing (#3) (#10)", { "src/c.js": "1\n" });
    run("switch", "-q", "-c", "b11"); commit("2026-11-08", "side", { "src/d.js": "1\n" }); run("switch", "-q", "main");
    dated("2026-11-09", "t@example.invalid", "merge", "-q", "--no-ff", "b11", "-m", "Merge pull request #11 from o/b11");
    run("switch", "-q", "-c", "b12"); commit("2026-11-10", "side two", { "src/e.js": "1\n" }); run("switch", "-q", "main");
    dated("2026-11-10", "t@example.invalid", "merge", "-q", "--no-ff", "b12", "-m", "Merge side (#12)"); // (two parents, and not the host's merge form)
    commit("2026-11-11", "Bump x from 3 to 4 (#13)", { "tools/package-lock.json": "z\n" }, "x-dependabot[bot]@users.noreply.github.com");
    commit("2026-11-12", "Bump x from 4 to 5 (#14)", { "tools/package-lock.json": "w\n" }, "dependabot[bot]@users.noreply.github.com");
    commit("2026-11-13", "Merge pull request #3 from some/dependabot/x (#20)", { "src/f.js": "1\n" }); // (a title that reads as a merge's, squash-merged: it is #20, and no branch of Dependabot's)
    process.chdir(dir); process.env.GITHUB_REPOSITORY = "some/project";
    const read = () => mergedPulls(["AGENTS.md"], "2026-11-02").merged.map(m => `${m.number}:${m.kind}:${m.lines}`).sort((a, b) => parseInt(a) - parseInt(b)).join(" ");
    const got = read();
    ok(got === "5:own:3 6:sync:0 7:update:0 8:own:2 10:own:1 11:own:1 13:own:2 14:update:0 20:own:1", "squashes by trailing (#N), files and exact Dependabot author after optional +", got);
    ok(!got.split(" ").some(g => /^(1|3|9|12):/.test(g)) && mergedPulls(["AGENTS.md"]).merged.length === got.split(" ").length, "exclude roots, nonterminal numbers and unrelated merges");
    const files = n => mergedPulls(["AGENTS.md"]).merged.find(m => m.number === n).files.join(" ");
    ok(files(6) === "core-manifest.md core/a.md" && files(11) === "src/d.js", "each is given with the files it changed, a squash's against its parent and a merge's against its first (#2386)", `${files(6)} | ${files(11)}`);
    run("mv", "src/a.js", "src/g.js"); dated("2026-11-14", "t@example.invalid", "commit", "-q", "-m", "Rename it (#21)");
    ok(files(21) === "src/a.js src/g.js", "a renamed file is given under both its names, so a review that names either names a file of the change", files(21));
    // The moment a rule reached the clone (review-record.mjs, shownSince; #2386), from git itself: here a copy's file, brought by a merge.
    const tip = () => mergedPulls(["AGENTS.md"]).merged[0].sha, lead = `- **${SHOWN_LEAD}** (#2386).\n`;
    ok(tip() === run("rev-parse", "HEAD").trim() && shownSince(tip()) === null, "the newest merged pull request stands first, and a clone no commit brought the rule to has no moment");
    run("switch", "-q", "-c", "b22"); commit("2026-11-15", "side three", { "core/tasks/reviews.md": lead }); run("switch", "-q", "main");
    commit("2026-11-16", "Other work (#23)", { "src/h.js": "1\n", "docs/tasks/reviews.md.txt": lead });
    dated("2026-11-17", "t@example.invalid", "merge", "-q", "--no-ff", "b22", "-m", "Merge pull request #22 from o/b22");
    const window = cap(mergedPulls([], "2026-11-17", true).merged, new Map([[22, tookOf.get(1)]]));
    ok(window.priced === 1 && window.of === 10 && summed("cap", window).includes("remaining budget unknown"),
      "--since cannot hide unpriced #23 from the cap");
    const came = shownSince(tip());
    ok(Date.parse(came) === Date.parse("2026-11-17T12:00:00Z"), "use the merge date of the rule in tasks/reviews.md alone", String(came));
    commit("2026-11-18", "Change the rule's file (#24)", { "core/tasks/reviews.md": `${lead}More.\n` });
    commit("2026-11-19", "Say it twice (#25)", { "core/tasks/reviews.md": `${lead}${lead}` });
    ok(shownSince(tip()) === came && shownSince(run("rev-parse", "HEAD~3").trim()) === null, "later commits that change the file, or say the lead again, leave the moment at the oldest, and a tip from before the rule has none");
    delete process.env.GITHUB_REPOSITORY; console.error = () => {};
    const unknown = read(); console.error = noted;
    ok(unknown.includes("7:own:1") && unknown.includes("14:own:2"), "where the repository is not known, no squash commit counts as an update of Dependabot's, as no merge does", unknown);
    process.env.GITHUB_REPOSITORY = repo;
    writeFileSync(join(dir, "SECURITY.md"), "3. **the rule files:** `AGENTS.md`;\n");
    commit("2026-11-23", "Update the copy (#26)", { "core/a.md": "version\n", "checks/defaults.json": "{}\n" });
    commit("2026-11-24", "Adjust the licence configuration (#27)", { "checks/licences.json": "{}\n" });
    commit("2026-11-25", "Update setup (#28)", { "setup/build.js": "setup\n" });
    commit("2026-11-30", "Add a product export (#29)", { "src/export.js": "export\n" });
    const evidence = mergedPulls(rules, "2026-11-23").merged;
    const recorded = tasks(evidence.map(({ number, sha }) => ({ number, sha, task: number + 10,
      purpose: ["sync", "upkeep", "upkeep", "product"][number - 26] })));
    const report = table(evidence, week, taskReader(repo, recorded));
    ok(report[0].tasks?.sync === 1 && report[0].tasks.upkeep === 2 && report[0].tasks.product === 0 &&
      report[0].mixed === 1 && report[0].own === 2 && report[0].lines === 3 && report[1].tasks.product === 1,
      "a sync with project files, its licence configuration and setup are core tasks, while an export is product work");
    const records = scratchDir("task-records-"), output = join(records, "report");
    const { env, ghData } = ghStandIn(process.env, records, dir);
    const jsonLines = [30, 80, 5].map((n, i) => {
      const amounts = body(n).replace(/out \d+/u, "out " + n * 100);
      return [26 + i, repo, amounts + amounts.replace("Session so far:", " This pull request:")];
    });
    writeFileSync(ghData, JSON.stringify({ "pulls[?]state=all": { jsonLines: [...jsonLines, [55, repo, ""]] } }));
    writeFileSync(join(records, "private.json"), recorded);
    const runReport = (...args) => {
      const input = openSync(join(records, "private.json"), "r"), out = openSync(output, "w");
      try {
        execFileSync(process.execPath, [join(here, "scripts/core-cost.mjs"), "--since", "2026-11-23", ...args],
          { env, stdio: [input, out, "pipe"], timeout: 30000 });
      } finally { closeSync(input); closeSync(out); }
      return readFileSync(output, "utf8");
    };
    const plain = runReport(), supplied = runReport("--tasks");
    ok(supplied.includes("declared purpose per merge") && supplied.includes("unverified"),
      "the weekly report distinguishes supplied purposes from verified tasks and outcomes");
    ok(/week of 2026-11-23 +3 +0 +1 +2 .*100%/u.test(supplied) && /week of 2026-11-30 +1 +1 .* 0%/u.test(supplied) &&
      !supplied.includes(repo) && !supplied.includes(evidence[0].sha) && !plain.includes("%") && plain.includes("--tasks"),
      "the plain git command accepts historical evidence privately and shows no share without it", supplied + plain);
    const costs = runReport("--cost");
    ok(/week of 2026-11-23 +3 +0 +0 +0 +0 +0 +3 +unknown .*30 \(of 3\) +3,000 +- +- +- +3 of 3/u.test(costs) &&
      !costs.includes("%"), "the public page command gives historical amounts without assigning a purpose", costs);
    for (const task of [29, 55]) {
      const { number, sha } = evidence.find(m => m.number === 26);
      writeFileSync(join(records, "private.json"), tasks([{ number, sha, task, purpose: "sync" }]));
      let conflict = false;
      try { runReport("--tasks", "--cost"); }
      catch (e) { conflict = e.status === 1 && String(e.stderr).includes("conflicting task evidence") && !String(e.stderr).includes(sha); }
      ok(conflict && !readFileSync(output, "utf8"), "a PR known only from history or the price list cannot be cited as an issue");
    }
  } finally { console.error = noted; process.chdir(here); if (was === undefined) delete process.env.GITHUB_REPOSITORY; else process.env.GITHUB_REPOSITORY = was; }
}

done("the core’s measurement");
