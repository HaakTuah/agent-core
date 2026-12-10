// Tests of the core's own measurement (core-cost.mjs): what a merged pull request counts as, the week it falls in, what
// a session-cost line reads as, which pull requests can be priced, and the table. Node's own modules only; the calls
// to git and gh are the program's own and are not made here.
//
//   node tests/core-cost-test.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { mended } from "../scripts/mend.mjs";
import { CAP_DAYS, mergedPulls, EVERY, REPO, cap, classify, pullsOf, sumOf, summed, sums, rulesFor, defaultRef, median, priced, print, reading, readings, sessionOf, table, weekOf } from "../scripts/core-cost.mjs";
import { SHOWN_LEAD, shownSince } from "../scripts/review-record.mjs";
import { dayOf, shallowGap } from "../scripts/shallow.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { line } from "../scripts/session-cost.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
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

const sample = line({ answers: 1234, sum: { input_tokens: 7, cache_creation_input_tokens: 2000000, cache_read_input_tokens: 30000000, output_tokens: 456789 }, families: ["Opus"] });
ok(JSON.stringify(reading(`The change.\n\n${sample}\n\nmore`)) === JSON.stringify({ answers: 1234, input: 7, written: 2000000, read: 30000000, out: 456789, own: null }), "the line session-cost.mjs prints is read back, count for count", sample);
const share = line({ answers: 2000, sum: { input_tokens: 9, cache_creation_input_tokens: 3000000, cache_read_input_tokens: 40000000, output_tokens: 500000 }, families: ["Opus", "Sonnet"] },
  { answers: 300, sum: { input_tokens: 2, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 50 }, families: ["Sonnet"] });
ok(JSON.stringify(reading(`${share}\n`)?.own) === JSON.stringify({ answers: 300, input: 2, written: 100, read: 1000, out: 50 }) && reading(share).answers === 2000, "a line with the pull request's own share: both read back", share);
ok(reading(line({ answers: 5, sum: { input_tokens: 1, cache_creation_input_tokens: 1, cache_read_input_tokens: 1, output_tokens: 1 }, families: [] }, { why: "run on no branch" })).own === null, "a line that gives the session's whole has no share of its own");
ok(reading("no line here") === null && reading(`> ${sample}`) === null && reading(null) === null, "a description without the line at a line's start gives none");
ok(sessionOf("x\nhttps://claude.ai/code/session_01AbC\n") === "session_01AbC" && sessionOf("nothing") === "", "the session is the one the description's link names");
ok(sessionOf("Follows https://claude.ai/code/session_01Old.\n\nhttps://claude.ai/code/session_01New\n") === "session_01New", "a description that cites another session's link above its own is its own session's");

const r = (answers, out) => ({ answers, input: 1, written: answers * 10, read: answers * 100, out });
const took = priced([
  { number: 5, session: "a", reading: r(150, 900) }, { number: 3, session: "a", reading: r(100, 500) }, // (given out of order)
  { number: 4, session: "b", reading: r(40, 80) },
  { number: 6, session: "a", reading: r(120, 700) }, // (the line dropped: the record lost answers)
  { number: 7, session: "a", reading: r(130, 760) },
  { number: 8, session: "", reading: r(999, 999) }, { number: 9, session: "a", reading: null },
  { number: 10, session: "a", reading: r(130, 760) }, // (nothing spent since)
]);
ok(took.get(5)?.answers === 50 && took.get(5)?.out === 400 && took.get(7)?.answers === 10 && took.get(7)?.out === 60, "a pull request took what its session's line rose by since that session's one before");
ok(!took.has(3) && !took.has(4) && !took.has(6) && !took.has(8) && !took.has(9) && !took.has(10) && took.size === 2, "the first of a session, a line that dropped, no session, no line and no rise are not priced");
const gap = priced([{ number: 1, session: "a", reading: r(100, 500) }, { number: 2, session: "a", reading: null }, { number: 3, session: "a", reading: r(180, 900) }, { number: 4, session: "a", reading: r(200, 950) }]);
ok(!gap.has(3) && gap.get(4)?.answers === 20, "after a pull request of the session with no line, the next is not priced with what both took, and the one after is again");
const shares = priced([{ number: 1, session: "a", reading: r(100, 500) }, { number: 2, session: "a", reading: { ...r(150, 700), own: r(30, 90) } },
  { number: 3, session: "", reading: { ...r(9, 9), own: r(4, 8) } }, { number: 4, session: "a", reading: r(160, 800) }, { number: 5, session: "a", reading: { ...r(200, 900), own: { ...r(0, 0), answers: 0 } } }]);
ok(shares.get(2)?.answers === 30 && shares.get(2)?.out === 90 && shares.get(2)?.into === 3301 && shares.get(3)?.answers === 4 && shares.get(4)?.answers === 10 && !shares.has(1) && !shares.has(5),
  "a pull request's own share prices it, whatever its session or the rise; the rest by the rise; a share of no answer prices none", JSON.stringify([...shares]));
ok(reading(`${line({ answers: 5, sum: { input_tokens: 1, cache_creation_input_tokens: 1, cache_read_input_tokens: 1, output_tokens: 1 }, families: [] })} This pull request: 99999999999999999999 answers; tokens in 1, cache written 1, cache read 1, out 1.`).own === null,
  "a share whose count is past a safe whole number is read as none");
const fell = priced([{ number: 1, session: "a", reading: r(100, 500) }, { number: 2, session: "a", reading: r(150, 400) }]);
ok(!fell.has(2), "a line whose answers rose while another part dropped is not priced");
const unmerged = priced([{ number: 1, session: "a", reading: r(100, 500) }, { number: 2, session: "a", reading: r(150, 700) }, { number: 3, session: "a", reading: r(180, 900) }]);
ok(unmerged.get(3)?.answers === 30, "given every pull request of a session, one left unmerged between two merged ones keeps the later from being charged for both (the program reads them all)");
// the cap of a move (#515): what the pull requests merged in the 14 days up to the newest merge took
const tookOf = new Map([[1, { answers: 10, out: 100, into: 1000 }], [2, { answers: 20, out: 200, into: 2000 }], [3, { answers: 40, out: 400, into: 4000 }]]);
const capOf = cap([{ number: 1, when: "2026-10-01T10:00:00Z" }, { number: 2, when: "2026-11-03T10:00:01Z" }, { number: 3, when: "2026-11-17T10:00:00Z" }, { number: 4, when: "2026-11-16T09:00:00Z" }], tookOf);
ok(CAP_DAYS === 14 && capOf.answers === 60 && capOf.out === 600 && capOf.into === 6000 && capOf.priced === 2 && capOf.of === 3 && capOf.from === "2026-11-03" && capOf.to === "2026-11-17",
  "the cap sums what the pull requests merged in the 14 days up to the newest merge took, one not priced counted and adding nothing, one older left out", JSON.stringify(capOf));
ok(cap([], tookOf) === null && sumOf(tookOf, [1, 3, 9]).answers === 50 && sumOf(tookOf, [1, 3, 9]).priced === 2 && sumOf(tookOf, []).of === 0, "with no merge there is no cap, and a move's own pull requests are summed by their numbers");
ok(summed("x", sumOf(tookOf, [2, 3])) === "x: 60 answers, 600 output tokens, 6,000 tokens carried in, from 2 of 2 pull requests priced (a floor: one not priced adds nothing).", "a sum is said in one line");
const refused = [];
ok(pullsOf(["--cap"], m => refused.push(m)) === null && pullsOf(["--pulls", "3,15"], m => refused.push(m)).join() === "3,15" && !refused.length, "--pulls names pull requests by their numbers, and with none given there are none");
pullsOf(["--pulls", "3;rm"], m => refused.push(m)); pullsOf(["--pulls"], m => refused.push(m));
ok(refused.length === 2 && refused.every(m => m.startsWith("--pulls takes the numbers")), "anything else after --pulls is refused", refused.join("\n"));
const both = sums([{ number: 2, when: "2026-11-10T00:00:00Z" }, { number: 3, when: "2026-11-17T00:00:00Z" }], tookOf, true, [1]).split("\n");
ok(both.length === 2 && both[0].startsWith("The cap of a move (core/tasks/moves.md), what the pull requests merged from 2026-11-03 to 2026-11-17 took: 60 answers") && both[1].startsWith("What pull requests #1 took: 10 answers")
  && sums([], tookOf, false, null) === "", "--cap and --pulls each print their line, and neither asked prints nothing", both.join("\n"));
// what gh gives of each pull request: only the repository's own count, a fork's is as if it were not there
const link = "https://claude.ai/code/session_a", body = n => `x\n\nSession so far: ${n} answers (Opus); tokens in 1, cache written ${n * 10}, cache read ${n * 100}, out ${n * 5}.\n\n${link}`;
const own = [[1, "Some/Project", body(100)], [3, "some/project", body(150)]];
const honest = priced(readings(own, "some/project", 1)).get(3)?.answers;
ok(honest === 50, "a session's two pull requests, read from their descriptions, price the second by what rose", String(honest));
for (const [what, forged] of [["a lower line", body(1)], ["a line just below the next", body(149)], ["the session's link and no line", `x\n${link}`]]) {
  const got = priced(readings([...own, [2, "outsider/project", forged]], "some/project", 1)).get(3)?.answers;
  ok(got === 50, `a fork's pull request between them that names the session, with ${what}, changes nothing`, String(got));
}
ok(priced(readings([...own, [2, null, body(1)]], "some/project", 1)).get(3)?.answers === 50 && readings([[2, "", body(1)], [0, "some/project", body(1)]], "some/project", 1).length === 0, "nor does one whose fork is gone, and one from before the oldest merge is not read");
ok(median([3, 1, 2]) === 2 && median([4, 1, 3, 2]) === 2.5 && median([]) === null, "the median");

const merged = [
  { number: 1, when: "2026-11-03T10:00:00Z", kind: "own", lines: 100, took: null },
  { number: 2, when: "2026-11-10T10:00:00Z", kind: "own", lines: 40, took: { answers: 30, out: 3000 } },
  { number: 3, when: "2026-11-10T11:00:00Z", kind: "sync", lines: 0, took: { answers: 80, out: 9000 } },
  { number: 4, when: "2026-11-11T11:00:00Z", kind: "upkeep", lines: 0, took: null },
  { number: 5, when: "2026-11-12T11:00:00Z", kind: "update", lines: 0, took: { answers: 5, out: 50 } },
];
const rows = table(merged, m => `week of ${weekOf(m.when)}`);
ok(rows.length === 2 && rows[0].key === "week of 2026-11-02" && rows[1].all === 4 && rows[1].own === 1 && rows[1].sync === 1 && rows[1].upkeep === 1 && rows[1].update === 1 && rows[1].lines === 40 && rows[1].unpriced === 1, "the weeks in order, each with its counts");
const text = print(rows, true).split("\n");
ok(text.length === 3 && /\b50%/.test(text[2]) && /\b0%/.test(text[1]) && text[2].includes("30 (of 1)") && text[2].includes("80 (of 1)") && text[2].includes("3 of 4"), "the table: the core's share is its syncs and upkeep of all merged, and each median says of how many", text.join("\n     "));
ok(!print(rows, false).includes("answers"), "without --cost the table says nothing of cost");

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
    ok(got === "5:own:3 6:sync:0 7:update:0 8:own:2 10:own:1 11:own:1 13:own:2 14:update:0 20:own:1", "squash-merged pull requests are counted by the trailing (#N), as merged ones are, each kind read from its files against its one parent, a Dependabot one by its author's address, whole or after a +, never as the tail of another", got);
    ok(!got.split(" ").some(g => /^(1|3|9|12):/.test(g)) && mergedPulls(["AGENTS.md"]).merged.length === got.split(" ").length, "a subject with (#N) not at its end, a commit with none, a root commit and a commit of two parents that is not the host's merge form are no pull request");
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
    const came = shownSince(tip());
    ok(Date.parse(came) === Date.parse("2026-11-17T12:00:00Z"), "the moment is the date of the commit on the first-parent line that brought the rule's lead to a tasks/reviews.md, a merge's own and not its side commit's, another file that holds the lead aside", String(came));
    commit("2026-11-18", "Change the rule's file (#24)", { "core/tasks/reviews.md": `${lead}More.\n` });
    commit("2026-11-19", "Say it twice (#25)", { "core/tasks/reviews.md": `${lead}${lead}` });
    ok(shownSince(tip()) === came && shownSince(run("rev-parse", "HEAD~3").trim()) === null, "later commits that change the file, or say the lead again, leave the moment at the oldest, and a tip from before the rule has none");
    delete process.env.GITHUB_REPOSITORY; console.error = () => {};
    const unknown = read(); console.error = noted;
    ok(unknown.includes("7:own:1") && unknown.includes("14:own:2"), "where the repository is not known, no squash commit counts as an update of Dependabot's, as no merge does", unknown);
  } finally { console.error = noted; process.chdir(here); if (was === undefined) delete process.env.GITHUB_REPOSITORY; else process.env.GITHUB_REPOSITORY = was; }
}

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on the core's measurement`);
process.exitCode = failed ? 1 : 0;
