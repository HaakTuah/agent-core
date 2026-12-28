// Tests the dose (scripts/dose.mjs): the state read from the shares, the one a project names instead, when
// an audit is due in each state and when it is the owner's to see, what is cleaned first, and whole runs in a scratch
// repository: the two tasks the scheduled look keeps, the share the cleaning lane got, and an audit recorded. Run by
// the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/dose-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditDue, auditIsDue, auditOf, BATCH, cleaningDue, DAYS, DEBT, configOf, fileOf, MOVED, named, reading, rulesOf, STANDARD, stateOf, TITLES, worstFirst } from "../scripts/dose.mjs";
import { atAudit } from "../scripts/dose-history.mjs";
import { plan } from "../scripts/look-keep.mjs";
import { dueNow } from "../scripts/look.mjs";
import { mended } from "../scripts/mend.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { shallowCopy } from "../scripts/scratch-shallow.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500).replace(/\n/g, "\n     ")}`}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- the state ----
ok(stateOf({ listed: 0, read: 0 }) === "in standard" && stateOf({ listed: 5, read: 1000 }) === "in standard" && stateOf({ listed: 6, read: 1000 }) === "paying down" && stateOf({ listed: 50, read: 1000 }) === "paying down" && stateOf({ listed: 51, read: 1000 }) === "in debt",
  `the state is read from the share the baseline lists: in standard to ${STANDARD}, in debt past ${DEBT}, paying down between`);
ok(stateOf({ listed: 500, read: 1000 }, "in standard") === "in standard" && named("| *dose* | `paying down` |") === "paying down" && named("the *dose*: `in debt`, on the owner's word") === "in debt" && named("| *dose* | soon |") === null && named("`in debt` is a state\n| *copies check* | x |") === null,
  "a project's owner names the state instead, in one line of its rules; a line that names none changes nothing");

// ---- when an audit is due ----
const at = "2026-12-20T05:00:00Z", day = n => new Date(Date.parse(at) - n * 86400000).toISOString().slice(0, 10);
const due = (state, audited, listed = 100, read = 1000) => auditDue({ state, audited, listed, read, at });
ok(due("in debt", null).why.includes("no audit yet") && due("paying down", { day: "soon", listed: 1, read: 1 }).why.includes("no audit yet") && due("in standard", null) === null, "where no audit is recorded, one is due in debt and paying down, none in standard");
ok(due("paying down", { day: day(DAYS - 1), listed: 100, read: 1000 }) === null && same(due("paying down", { day: day(DAYS), listed: 100, read: 1000 }), { why: `the audit of ${day(DAYS)} is ${DAYS} days old`, owner: false }), `paying down, an audit is due ${DAYS} days after the last, and is never the owner's to see`);
ok(due("in debt", { day: day(3), listed: 111, read: 1000 }) === null && due("in debt", { day: day(3), listed: 112, read: 1000 }).why.includes("a cleaning batch is done") && due("paying down", { day: day(3), listed: 200, read: 1000 }) === null,
  `in debt, an audit is due after each cleaning batch: the baseline ${BATCH} smaller than at the last`);
ok(due("in debt", { day: day(DAYS), listed: 100, read: 1000 }).owner === true && due("in debt", { day: day(DAYS), listed: 90, read: 1000 }).owner === true && due("in debt", { day: day(DAYS), listed: 101, read: 1000 }).owner === false,
  "in debt, an audit that comes due by its days with the baseline no smaller than at the last is the owner's to see");
ok(due("in standard", { day: day(400), listed: 0, read: 1000 }) === null && due("in standard", { day: day(2), listed: 0, read: 800 }).why.includes("much of the code has changed") && due("in standard", { day: day(2), listed: 0, read: 1334 }) !== null && due("in standard", { day: day(2), listed: 0, read: 801 }) === null,
  `in standard, an audit is due only once what the check reads has moved by ${MOVED} since the last`);
ok(auditOf({ day: "2026-11-15", listed: 3, read: 9 }) !== null && auditOf({ day: "2026-11-15", listed: -1, read: 9 }) === null && auditOf({ day: "15 November", listed: 3, read: 9 }) === null && auditOf(null) === null, "an audit's record is read only where it holds a day and two counts");

// ---- what is cleaned first ----
ok(same(["function: src/a.js#f#2", "crossing: rules -> view: src/r/a.js -> src/v/b.js", "inside: (no system) -> rules: main.js -> src/r/x.js", "cycle: a.js -> b.js", "platform: src/x.js -> electron", "package: src/y.js -> @x/y", "clock: src/r/t.js: new Date()", "change: src/a.js: a change's heading", "screen: src/t.test.js -> playwright"].map(fileOf),
  ["src/a.js", "src/r/a.js", "main.js", "a.js", "src/x.js", "src/y.js", "src/r/t.js", "src/a.js", "src/t.test.js"]), "an entry's file is the function's own, or the importing one, or a comment's or a test's");
const first = worstFirst(["function: a.js#f", "function: a.js#g", "function: b.js#f", "cycle: c.js -> a.js", "function: d.js#f"], new Map([["a.js", 1], ["b.js", 9], ["c.js", 0]]));
ok(same(first.map(f => f.file), ["b.js", "a.js", "c.js", "d.js"]) && first[1].entries === 2 && first[0].changes === 9, "worst first breaks ties by file name", JSON.stringify(first));
const weighted = worstFirst(["function: a.js#f", "function: z.js#f", "function: z.js#g", "function: z.js#h"], new Map([["a.js", 1]]));
ok(same(weighted.map(f => f.file), ["z.js", "a.js"]), "three entries with zero changes outrank one entry with one change", JSON.stringify(weighted));

// ---- whole runs, in a scratch repository ----
const script = fileURLToPath(new URL("../scripts/dose.mjs", import.meta.url)), shape = fileURLToPath(new URL("../scripts/shape.mjs", import.meta.url));
const dir = scratchDir("dose-test-");
const git = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
const run = (file, args = [], base = "") => { const r = spawnSync(process.execPath, [file, ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, SHAPE_BASE: base } }); return { status: r.status, out: `${r.stdout}${r.stderr}` }; };
const commit = what => { git("add", "-A"); git("commit", "-q", "-m", what); };
const long = (name, lines) => `export function ${name}(a) {\n${"  if (a) a++;\n".repeat(lines - 2)}}\n`;
const manifest = "# Core manifest\n\n## Slots\n| Slot | Here |\n| --- | --- |\n| *shape check* | `core/scripts/shape.mjs` with `checks/shape.json` |\n";
const now = new Date().toISOString();
git("init", "-q", "-b", "main");
put("core-manifest.md", manifest);
put("src/a.js", long("one", 70) + long("two", 80) + "export const fine = 1;\n");
put("src/b.js", long("three", 90));
put("spec/café-test.mjs", "new Date();\n");
put("src/overlap-test.mjs", "new Date();\n");
commit("a project");
ok(reading(manifest, dir) === null && cleaningDue({ manifest, at: now, root: dir }).body === null && auditIsDue({ manifest, at: now, root: dir }).body === null && /No config of the shape check/.test(run(script).out),
  "a project with no config of the shape check has no dose: the look keeps no issue for it");
put("checks/shape.json", JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"], tests: ["spec/*-test.mjs", "src/*-test.mjs"] }));
run(shape, ["checks/shape.json", "--first"]);
commit("the shape check");
for (const n of [1, 2, 3]) { put("src/b.js", `${long("three", 90)}// touched ${n}\n`); commit(`change ${n} to b`); }
let r = reading(manifest, dir);
ok(r.state === "in debt" && r.listed === 5 && r.read === 3 && r.named === null, "its state is read from its baseline and its code", JSON.stringify({ state: r.state, listed: r.listed, read: r.read }));
let cleaning = cleaningDue({ manifest, at: now, root: dir });
ok(cleaning.title === TITLES.cleaning && /\*\*in debt\*\*/.test(cleaning.body) && /most of the work/.test(cleaning.body) && /0 of the 5 changes that reached this branch in the last 30 days lowered the baseline/.test(cleaning.body)
  && cleaning.body.indexOf("`src/b.js`: 1 listed, changed 4 times") > 0 && cleaning.body.indexOf("`src/b.js`: 1 listed") < cleaning.body.indexOf("`src/a.js`: 2 listed, changed 1 times") && /node core\/scripts\/shape\.mjs --write/.test(cleaning.body),
  "in debt, the cleaning task says the state, the lane's share and what it got, the files worst first, and how", cleaning.body);
let audit = auditIsDue({ manifest, at: now, root: dir });
ok(audit.title === TITLES.audit && audit.owner === false && /no audit yet/.test(audit.body) && /core\/tasks\/cleaning\.md/.test(audit.body) && /dose\.mjs --audited/.test(audit.body) && !/read-total/.test(audit.body), "and an audit is due, since none is recorded, its reader given the core's candidates of the total read only in the core's own repository", audit.body);
r = run(script, ["--audited"]);
const baseline = () => JSON.parse(fs.readFileSync(path.join(dir, "checks/shape-baseline.json"), "utf8"));
ok(r.status === 0 && same(baseline().audited, { day: now.slice(0, 10), listed: 5, read: 3 }) && Object.keys(baseline().listed).length === 5 && run(shape).status === 0, "--audited records the day and the counts in the baseline, which the shape check still reads", r.out);
ok(auditIsDue({ manifest, at: now, root: dir }).body === null, "after which no audit is due");
// #558. Let the shape check read a real --audited change against the commit just before it.
{
  const file = `docs/audits/${baseline().audited.day}-shape.md`;
  const scores = Array.from({ length: 13 }, (_, i) => `Q${i + 1}: ${i % 4} — some evidence`);
  const check = () => run(shape, [], "HEAD");
  const fails = pattern => { const result = check(); return result.status === 1 && mended(result.out) && pattern.test(result.out); };
  ok(fails(/no new report/), "an audit record needs a new report in the same change");
  const source = file.replace(/\.md$/u, ".go");
  put(source, 'package example\nconst report = "two owners"\n');
  git("add", source);
  ok(fails(/no new report/), "dated source in a language the shape check does not parse cannot stand in for the report");
  fs.unlinkSync(path.join(dir, source));
  put(file, scores.slice(0, -1).join("\n"));
  git("add", file);
  ok(fails(/question\(s\) 13\./), "a report omitting the last question fails with its number and mend");
  put(file, scores.join("\n"));
  const green = check();
  ok(green.status === 0, "the dose writer and a new dated report alone pass against the base", green.out);
  put("src/a.js", git("show", "HEAD:src/a.js") + "// extra\n");
  ok(fails(/other files/), "code bundled with the audit fails even when it breaks no shape mark");
  put("src/a.js", git("show", "HEAD:src/a.js"));
  const name = "checks/shape-baseline.json", held = baseline();
  put(name, JSON.stringify({ ...held, grown: { other: "unrelated" } }));
  ok(fails(/outside the audit record/), "only the dose's record may change in the shape baseline");
  put(name, JSON.stringify({ ...held, audited: { ...held.audited, extra: true } }));
  ok(fails(/outside the audit record/), "the audit record cannot conceal unrelated fields either");
  put(name, JSON.stringify(held));
  const extra = "checks/strength-baseline.json";
  put(extra, "{}");
  git("add", extra);
  ok(fails(/other files/), "an unconfigured mutation tool grants no strength baseline exception");
  fs.unlinkSync(path.join(dir, extra));
}
commit("the audit recorded");
ok(run(shape, [], "HEAD^").status === 0, "the committed default report and dose record still pass");
ok(/0 of the 6 changes that reached this branch in the last 30 days lowered the baseline/.test(cleaningDue({ manifest, at: new Date().toISOString(), root: dir }).body), "a change that only records an audit lowered nothing, and is no part of the cleaning lane's share");
const later = new Date(Date.parse(now) + (DAYS + 1) * 86400000).toISOString();
audit = auditIsDue({ manifest, at: later, root: dir });
ok(audit.owner === true && /For the owner to see/.test(audit.body) && /no smaller than at the last audit \(5 then\)/.test(audit.body) && /Nothing fails/.test(audit.body), "a month on, in debt and no smaller, the audit's task is the owner's to see, and says that nothing fails", audit.body);
put("src/b.js", "export const three = 3;\n");
run(shape, ["--write"]);
commit("b cleaned");
cleaning = cleaningDue({ manifest, at: new Date().toISOString(), root: dir });
ok(/1 of the 7 changes/.test(cleaning.body) && !/src\/b\.js/.test(cleaning.body), "a change that lowers the baseline counts to the cleaning lane's share", cleaning.body);
ok(/a cleaning batch is done/.test(auditIsDue({ manifest, at: now, root: dir }).body), "and a batch done makes the next audit due");
for (const n of [1, 2, 3]) { put("spec/café-test.mjs", `new Date();\n// touched ${n}\n`); commit(`change ${n} to the test`); }
put("spec/helper.mjs", "export const helper = 1;\n");
commit("a file outside the configured paths");
cleaning = cleaningDue({ manifest, at: new Date().toISOString(), root: dir });
const order = cleaning.body?.split("\n").filter(line => line.startsWith("- `"));
ok(same(order, ["- `spec/café-test.mjs`: 1 listed, changed 4 times", "- `src/a.js`: 2 listed, changed 1 times", "- `src/overlap-test.mjs`: 1 listed, changed 1 times"])
  && /newest 8 commits/.test(cleaning.body), "cleaning history preserves selected path names and counts each once per commit", cleaning.body);
git("symbolic-ref", "HEAD", "refs/heads/unborn");
try {
  const unavailable = cleaningDue({ manifest, at: now, root: dir }), cli = run(script);
  ok(unavailable.body === null && /could not read.*history/i.test(unavailable.unread) && cli.status === 1 && mended(cli.out),
    "an unreadable cleaning history leaves the issue as it stands and the script gives the mend", cli.out);
} finally { git("symbolic-ref", "HEAD", "refs/heads/main"); }
// A shallow clone holds no history before its boundary: the cleaning task is left as it stands, unread, and the script fails, each with the mend (#1422).
{
  const cut = shallowCopy(dir, "shallow", 1);
  const gap = cleaningDue({ manifest, at: new Date().toISOString(), root: cut }), cli = spawnSync(process.execPath, [script], { cwd: cut, encoding: "utf8", env: { ...process.env, SHAPE_BASE: "" } });
  ok(gap.body === null && /shallow/.test(gap.unread) && /boundary/.test(gap.unread) && !/Mend:/.test(gap.unread), "in a shallow clone the cleaning task is left unread, not counted from the part the clone holds", gap.unread);
  ok(cli.status === 1 && mended(`${cli.stdout}${cli.stderr}`) && /git fetch --unshallow/.test(cli.stderr), "and the script fails there, saying the mend", `${cli.stdout}${cli.stderr}`);
  removeScratch(cut);
}
put("core-manifest.md", `${manifest}| *dose* | \`in standard\` |\n`);
run(script, ["--audited"]);
r = run(script);
ok(r.status === 0 && /\*\*in standard\*\* \(named so in the project's rules\)/.test(r.out) && /No cleaning beyond what the shape check holds/.test(r.out) && /No audit by a reader is due/.test(r.out)
  && cleaningDue({ manifest: fs.readFileSync(path.join(dir, "core-manifest.md"), "utf8"), at: now, root: dir }).body === null, "a state the owner names in one line of the manifest sets the dose instead", r.out);
{ // a manifest that stands but cannot be read is never read as none: the dose, the shape check and the records' check each fail, with the mend
  const kept = fs.readFileSync(path.join(dir, "core-manifest.md"), "utf8"), choices = fileURLToPath(new URL("../scripts/choices.mjs", import.meta.url));
  fs.rmSync(path.join(dir, "core-manifest.md")); fs.mkdirSync(path.join(dir, "core-manifest.md"));
  const got = [run(script), run(shape), run(choices)];
  ok(got.every(x => x.status === 1 && /core-manifest\.md stands but/.test(x.out) && mended(x.out)), "a manifest that stands but cannot be read fails the dose, the shape check and the choice records' check, each with the mend, never read as none", got.map(x => x.out).join("\n"));
  fs.rmSync(path.join(dir, "core-manifest.md"), { recursive: true }); put("core-manifest.md", kept);
}
// The project can move both records and name a tool. Its whole run's file is allowed, never run here.
{
  const at = "notes/checks/current.json", report = "reviews/code/2027-01-02.txt";
  const strength = "notes/checks/strength-baseline.json";
  const answers = Array.from({ length: 13 }, (_, i) => `| ${i + 1} | **${i % 4}** | 9 files |`);
  const table = ["| Question | Score | Evidence |", "|---|---|---|", ...answers].join("\n");
  const previous = baseline(), config = git("show", "HEAD:checks/shape.json");
  put("core-manifest.md", manifest + "| *audits* | `reviews/code/` |\n| *mutation tool* | `sample {lines}` |\n");
  put("checks/shape.json", JSON.stringify({ ...JSON.parse(config), baseline: at }));
  put(at, JSON.stringify({ ...previous, audited: { ...previous.audited, day: "2026-11-14" } }));
  commit("a project with an earlier audit");
  const start = git("rev-parse", "HEAD").trim();
  const check = () => run(shape, [], start);
  put(report, "An unrelated reading");
  git("add", report);
  ok(check().status === 0, "a dated file and no new dose record never call for scores");
  put(at, JSON.stringify({ ...previous, audited: { ...previous.audited, day: "2027-01-02" } }));
  put(strength, '{"whole":{"day":"2027-01-02"},"listed":{}}');
  put(report, table);
  commit("new audit with a strength baseline");
  const good = check();
  ok(good.status === 0 && !/by hand/.test(good.out), "a new table and the strength baseline beside the configured baseline pass", good.out);
  put(report, table.replace("**1**", "4"));
  const bad = check();
  ok(bad.status === 1 && /question\(s\) 2\./.test(bad.out) && mended(bad.out), "a score of 4 fails even with a permitted strength baseline", bad.out);
  put(report, "x".repeat((1 << 20) + 1));
  const huge = check();
  ok(huge.status === 1 && /1 MiB/.test(huge.out) && mended(huge.out), "a report over the reading limit is refused with its mend", huge.out);
  put("checks/shape.json", config);
}
put("checks/shape-baseline.json", "{}");
const unread = cleaningDue({ manifest, at: now, root: dir });
ok(unread.body === null && /no "listed" object/.test(unread.unread) && run(script).status === 1 && mended(run(script).out), "a baseline that cannot be read leaves the look's issue as it stands, and the script fails with the mend", `${unread.unread}\n${run(script).out}`);
ok(run(script, ["--sideways"]).status === 1 && mended(run(script, ["--sideways"]).out), "an option it does not know is refused, with its mend");

// #3352. Compare the same measures before and after older length records leave the file.
{
  const root = scratchDir("dose-length-");
  const g = (...args) => git("-C", root, ...args);
  const write = (name, value) => fs.writeFileSync(path.join(root, "checks", name), JSON.stringify(value));
  const check = at => auditIsDue({ manifest, at, root });
  const share = () => Number(/What it got: (\d+) of/u.exec(cleaningDue({ manifest, at: now, root }).body)?.[1]);
  const record = label => { write("b.json", { audited, listed }); g("add", "-A"); g("commit", "-q", "-m", label); };
  const audited = { day: new Date(Date.parse(now) - 86400000).toISOString().slice(0, 10), listed: 20, read: 100 };
  const entries = Array.from({ length: 20 }, (_, i) => [`function: src/a.js#f${i}`, { lines: 100, depth: i === 3 ? 6 : 0, branches: i === 2 ? 17 : i < 4 ? 0 : 16 }]);
  const listed = Object.fromEntries(entries);
  const key = i => entries[i][0];
  g("init", "-q", "-b", "main");
  fs.mkdirSync(path.join(root, "checks"));
  fs.mkdirSync(path.join(root, "src"));
  fs.writeFileSync(path.join(root, "src/a.js"), Array.from({ length: 100 }, (_, i) => `export function f${i}() {}\n`).join(""));
  write("shape.json", { baseline: "checks/b.json", code: ["src"] });
  // Write the audit as --audited does, with nothing else in the baseline changing.
  write("b.json", { listed });
  g("add", "-A"); g("commit", "-q", "-m", "pre-audit listing");
  record("old audit");
  const recovered = () => atAudit(configOf(manifest, root), root, audited);
  ok(recovered() === 18, "recover the blocking subtotal from the old audit, before any rewrite");
  const still = () => {
    const notice = check(later);
    return check(now).body === null && notice.owner === true && /no smaller.*18 then/u.test(notice.body);
  };
  ok(still() && share() === 0, "an unchanged legacy audit excludes length on both sides and keeps the owner's notice");
  delete listed[key(0)]; delete listed[key(1)];
  record("retired entries gone");
  ok(still() && share() === 0, "dropping old length-only records completes no batch, earns no credit and keeps the notice");
  listed[key(4)].lines--;
  record("one line shorter");
  ok(share() === 0, "one line shorter on a mixed entry earns no cleaning credit");
  const before = share();
  listed[key(2)].branches--; listed[key(2)].lines += 2;
  record("one fewer branch");
  ok(share() === before + 1, "a branch removed counts despite two extra lines");
  listed[key(3)].depth--; listed[key(3)].lines += 2;
  record("one less level");
  ok(share() === before + 2, "a level removed also counts despite two extra lines");
  delete listed[key(5)];
  record("one repaired");
  ok(check(now).body === null && check(later).owner === false, "a real repair removes the notice but is short of a batch after conversion");
  delete listed[key(6)];
  record("a second repair");
  ok(/a cleaning batch is done.*16.*18/u.test(check(now).body) && share() === 4, "a tenth smaller than the comparable audit makes a real batch");
  const config = { baseline: "checks/b.json", code: ["src"] };
  const saveConfig = text => {
    fs.writeFileSync(path.join(root, "checks/shape.json"), text);
    g("add", "-A"); g("commit", "-q", "-m", "configuration change");
  };
  for (const text of [JSON.stringify(config, null, 2), JSON.stringify({ ...config, suites: { tests: 120 } })]) {
    saveConfig(text);
    ok(/a cleaning batch is done.*16.*18/u.test(check(now).body) && !check(later).owner, "formatting and a suite mark leave the batch due");
  }
  const remains = root => {
    const [f] = dueNow({ manifest, at: now, root }, [auditIsDue]);
    return f.what === null && f.unread && plan(f.what, { state: "open" }, f.unread) === "nothing";
  };
  const unknown = () => {
    const notice = check(later);
    return remains(root) && check(now).body === null && notice.owner === true && /cannot compare/u.test(notice.body) && !/no smaller/u.test(notice.body);
  };
  const shallow = shallowCopy(root, "shallow", 1);
  const cut = at => auditIsDue({ manifest, at, root: shallow });
  ok(remains(shallow) && !cut(now).body && cut(later).owner && /cannot compare/u.test(cut(later).body), "a shallow copy claims no batch from a partial history");
  removeScratch(shallow);
  write("shape.json", { baseline: "checks/b.json", code: ["src"], marks: { depth: 5 } });
  ok(recovered() === null, "a changed depth limit makes the old subtotal incomparable");
  ok(unknown(), "a different config cannot stand in for the one audited");
  write("shape.json", { baseline: "checks/b.json", code: ["src"] });
  audited.read++;
  record("a conflicting audit on the same day");
  ok(unknown(), "conflicting records for one day leave progress uncertain and the owner informed");
  const note = "change: src/a.js: revision";
  listed[note] = { count: 3 };
  record("a comment count");
  listed[note].count--;
  record("a comment removed");
  ok(share() === 5, "historical counts still credit smaller non-function entries");
  listed[key(0)] = entries[0][1]; listed[key(1)] = entries[1][1];
  record("two legacy rows before the next audit");
  audited.day = now.slice(0, 10); audited.listed = 17;
  record("a new audit already counted the 17 held entries");
  delete listed[key(0)]; delete listed[key(1)]; delete listed[key(8)];
  record("length-only records gone with one repair");
  ok(check(now).body === null && check(later).owner === false && share() === 6, "a new audit never loses the old length entries twice");
  g("mv", "checks/b.json", "checks/other.json");
  write("shape.json", { baseline: "checks/other.json", code: ["src"] });
  g("add", "-A"); g("commit", "-q", "-m", "baseline moved");
  ok(unknown(), "an audit carried over from a different path cannot prove a batch");
  // A reused path can carry a different audit with exactly the same counts.
  write("b.json", { audited: { ...audited, day: day(4) }, listed: { ...listed, "lost: src/other.js": true } });
  g("add", "-A"); g("commit", "-q", "-m", "a former listing at the same path");
  write("b.json", { audited, listed });
  saveConfig(JSON.stringify(config));
  ok(unknown(), "pointing back to the same count on an old path proves nothing");
  audited.day = day(2); audited.listed = 15;
  delete listed[key(9)];
  record("different day and a different listing");
  delete listed[key(10)]; delete listed[key(11)];
  record("apparent batch");
  ok(unknown(), "a new audit bundled with changed entries leaves an open audit alone");
  audited.day = day(1); audited.listed = Object.keys(listed).length;
  record("audit with unmodified listing");
  delete listed[key(12)]; delete listed[key(13)];
  record("a batch");
  ok(/a cleaning batch is done/u.test(check(now).body), "a subsequent, verifiable audit ends uncertainty");
  const original = JSON.stringify(config);
  for (const bad of ["", "not JSON", JSON.stringify("<a>"), JSON.stringify({ ...config, baseline: "../other" }),
    JSON.stringify({ ...config, marks: { branches: -1 } }), original.padEnd((1 << 20) + 1)]) {
    saveConfig(bad);
    saveConfig(original);
    ok(unknown(), "malformed or oversized historical configuration leaves the audit open");
    // Start a fresh comparison to ensure the next bad value has to be read.
    audited.day = day(1 + audited.listed);
    audited.listed = Object.keys(listed).length;
    record("next audit");
    delete listed[Object.keys(listed)[0]];
    record("another repair");
    ok(check(later).owner === false, "a valid comparison works again after the bad input");
  }
  saveConfig(JSON.stringify({ ...config, changes: ["old marker"] }));
  audited.day = day(2); audited.listed = Object.keys(listed).length;
  record("audit with a project change marker");
  ok(recovered() === audited.listed, "the same change marker keeps the audit comparable");
  write("shape.json", { ...config, changes: ["new marker"] });
  ok(recovered() === null, "renaming a change marker invalidates the comparison even when the count stays the same");
  write("shape.json", config);
  // Three changes (listing, audit, batch) establish the comparison. Extend
  // that same history on independent branches without a process per commit.
  Object.assign(listed, Object.fromEntries(entries.slice(2)));
  record("starting point for the history bounds");
  audited.day = day(3); audited.listed = Object.keys(listed).length;
  record("audit for the history bounds");
  delete listed[key(2)]; delete listed[key(3)];
  record("a batch within bounds");
  const progress = () => ({ known: /a cleaning batch is done/u.test(check(now).body), unknown: remains(root) });
  const extend = (name, count, edit = () => "", inspect = progress) => {
    const history = Array.from({ length: count }, (_, i) =>
      `commit refs/heads/${name}\ncommitter t <t@example.invalid> 1700000000 +0000\ndata 1\nx\n` +
      (i ? "" : "from refs/heads/main\n") + edit(i)).join("");
    execFileSync("git", ["fast-import", "--quiet"], { cwd: root, input: history });
    g("symbolic-ref", "HEAD", "refs/heads/" + name);
    try { return inspect(); }
    finally { g("symbolic-ref", "HEAD", "refs/heads/main"); }
  };
  // The same cached JSON blob can have been a link in the intervening tree.
  const blob = g("rev-parse", "main:checks/shape.json").trim();
  const mode = value => i => `M ${i ? "100644" : value} ${blob} checks/shape.json\n`;
  ok(extend("link", 2, mode("120000"), unknown), "a historical link preserves uncertainty and the owner reminder even after the mode is restored");
  ok(extend("executable", 2, mode("100755")).known, "an executable regular file with identical contents preserves the batch");
  const changeConfig = i => {
    const text = JSON.stringify({ ...config, suites: { example: i + 1 } });
    return `M 100644 inline checks/shape.json\ndata ${text.length}\n${text}\n`;
  };
  ok(extend("within", 497).known && extend("outside", 498).unknown, "500 first parents suffice, aging out keeps the open audit");
  ok(extend("last", 29, changeConfig).known && extend("later", 30, changeConfig).unknown, "the 32nd path change counts, a missing predecessor proves nothing");
  const b = JSON.stringify({ audited, listed });
  const wide = size => {
    const file = path.join(root, "large");
    fs.writeFileSync(file, b.padEnd(size));
    const blob = g("hash-object", "-w", file).trim();
    return () => `M 100644 ${blob} checks/b.json\n`;
  };
  const max = 16 << 20, fits = wide(max);
  ok(extend("maximum", 1, fits).known && extend("larger", 1, wide(max + 1)).unknown, "16 MiB per baseline, never a prefix of a larger one");
  const other = wide(max - 1);
  ok(extend("total", 2, i => i ? fits() : other()).unknown, "32 MiB is a shared budget across baseline revisions");
  removeScratch(root);
}

// the core's own: its AGENTS.md names its config, and its state is read from it
const core = fileURLToPath(new URL("..", import.meta.url));
const own = reading(rulesOf(null, core).rules, core);
ok(own !== null && own.at === ".github/shape.json" && own.read > 0, "the core's own dose is read from the config its AGENTS.md names", own && own.at);

console.log(`${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;
