// Tests of the reading-size check's mark on a report (reading-size.mjs, "reports"; #460, point 5): the files where a
// project keeps its reports and audits stay under the split mark, what stood before listed in a baseline written beside
// the config and never failed, and each failure saying its mend. Run from a scratch project's copy of the core; every
// name and byte is made up. Git and Node's own modules. Its round trip (tests/round-trip-test.mjs): the baseline
// scripts/reading-size.mjs --write-reports writes is read back by the check itself, which each case below runs.
//
//   node tests/reading-size-reports-test.mjs
import fs from "node:fs";
import path from "node:path";
import { copied } from "../scripts/core-path-scratch.mjs";
import { configProject } from "../scripts/hostile.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { p, write, gitP, run, fails } = configProject("reading-size-reports", { core: true });

const MARK = 2000, CONFIG = "checks/sizes.json", BASELINE = "checks/reports-baseline.json";
const config = more => JSON.stringify({ each: 1000, read: {}, total: 1000, split: MARK, skip: ["core/"], ...more });
const text = n => `${"x".repeat(n - 1)}\n`;
const project = (files, more = { reports: ["reports/"] }) => {
  write(CONFIG, config(more));
  for (const [f, n] of Object.entries(files)) write(f, text(n));
  gitP("add", "-A");
};
const check = (...args) => run("reading-size.mjs", CONFIG, ...args);
const baseline = () => JSON.parse(fs.readFileSync(path.join(p, BASELINE), "utf8"));
const said = (r, re) => re.test(r.out);

// a project that names no reports is checked as before: a big file where reports might stand fails nothing
project({ "reports/a.md": 3000 }, {});
let r = check();
ok(r.status === 0 && !said(r, /mark of a report|reports-baseline|reports past it/u), "no \"reports\" in the config: a file past the mark in reports/ is not looked at as a report", r.out);

// a project that names its reports, with no baseline yet: what stands is noted, never failed, with the mend that writes it
write(CONFIG, config({ reports: ["reports/"] }));
r = check();
ok(r.status === 0 && said(r, /note reports\/a\.md is 3000 bytes, past the 2000-byte mark of a report/u) && said(r, /--write-reports/u), "named reports and no baseline: the file past the mark is noted and nothing fails, the note saying how to write the baseline", r.out);

// the baseline is written, listing each report past the mark with its size, the files under it left out
project({ "reports/b.md": 1500, "reports/sub/c.md": 2500, "other/d.md": 9000 });
r = check("--write-reports");
ok(r.status === 0 && JSON.stringify(baseline()) === JSON.stringify({ listed: { "reports/a.md": 3000, "reports/sub/c.md": 2500 } }), "--write-reports lists each report past the mark, in a folder inside the named ones too, and no file outside them or under the mark", r.out);
r = check();
ok(r.status === 0 && !said(r, /note reports/u), "round trip for reading-size.mjs: with the baseline written, the check passes and notes nothing", r.out);
ok(said(r, /no base to compare/u) && said(r, /Past 2\.0 KB: other\/d\.md, reports\/a\.md, reports\/sub\/c\.md; reports past it: 2/u),
  "without a comparison every large file is still named", r.out);

// a new report past the mark fails, with its mend; one under it does not
project({ "reports/e.md": 1999, "reports/f.md": 2001 });
r = check();
ok(fails(r) && said(r, /reports\/f\.md is 2001 bytes, past the 2000-byte mark of a report and not in the baseline\. Mend: /u) && !said(r, /e\.md/u), "a report past the mark that the baseline does not list fails, saying its mend", r.out);
gitP("rm", "-q", "--cached", "reports/f.md"); fs.rmSync(path.join(p, "reports/f.md"));

// a listed report that grows fails; one that shrinks asks the baseline be lowered; one under the mark or gone asks it be taken out
write("reports/a.md", text(3001)); gitP("add", "-A");
r = check();
ok(fails(r) && said(r, /reports\/a\.md is 3001 bytes, past the 3000 the baseline holds\. Mend: /u), "a listed report that grew past its size in the baseline fails, saying its mend", r.out);
write("reports/a.md", text(2900)); gitP("add", "-A");
r = check();
ok(fails(r) && said(r, /reports\/a\.md has shrunk to 2900 bytes\. Mend: .*--write-reports/u), "a listed report that shrank fails, asking the baseline be lowered", r.out);
r = check("--write-reports");
ok(r.status === 0 && baseline().listed["reports/a.md"] === 2900 && check().status === 0, "--write-reports lowers it, and the check passes", r.out);
write("reports/a.md", text(1000)); gitP("rm", "-q", "--cached", "reports/sub/c.md"); fs.rmSync(path.join(p, "reports/sub/c.md")); gitP("add", "-A");
r = check();
ok(fails(r) && said(r, /reports\/a\.md is listed in checks\/reports-baseline\.json but is no report past 2000 bytes now\. Mend: /u) && said(r, /reports\/sub\/c\.md is listed .* but is no tracked file\. Mend: /u), "a listed report under the mark, or no longer tracked, fails, saying its mend", r.out);

// writing again only lowers: it takes out what no longer stands and never adds a report past the mark
write("reports/g.md", text(5000)); gitP("add", "-A");
r = check("--write-reports");
ok(r.status === 0 && JSON.stringify(baseline()) === JSON.stringify({ listed: {} }) && fails(check()) && said(check(), /reports\/g\.md is 5000 bytes.*not in the baseline/u), "--write-reports with a baseline there only lowers it: a new report past the mark is never added, and still fails", r.out);
gitP("rm", "-q", "--cached", "reports/g.md"); fs.rmSync(path.join(p, "reports/g.md"));

// the config's form: a "reports" that is no list of paths is refused with its mend; a path of the copy of the core is not counted
for (const bad of ["reports/", ["reports/", 3], [""], { a: 1 }, null]) {
  write(CONFIG, config({ reports: bad }));
  ok(fails(check()), `a "reports" of ${JSON.stringify(bad)} is refused with its mend`, check().out);
}
write(CONFIG, config({ reports: ["core/"] })); write("core/reports/x.md", text(9000)); gitP("add", "-A");
ok(check().status === 0, "a report path inside the copy of the core is left out: the core's own check holds it");

// a baseline that is no regular file of the project's own, or no JSON of the form, is refused with its mend
write(CONFIG, config({ reports: ["reports/"] }));
for (const bad of ["{", "[]", '{"listed":[]}', '{"listed":{"reports/a.md":"x"}}', '{"listed":{"reports/a.md":0}}']) {
  write(BASELINE, bad);
  ok(fails(check()) && said(check(), /reports-baseline\.json/u), `a baseline of ${bad} is refused with its mend`, check().out);
}
// against the pull request's base the baseline only shrinks: a report it lists that the base's did not, or at a larger size, fails
write(BASELINE, JSON.stringify({ listed: { "reports/a.md": 3000 } })); write("reports/a.md", text(3000)); write("reports/g.md", text(2500));
gitP("add", "-A"); gitP("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-q", "-m", "the base");
write(BASELINE, JSON.stringify({ listed: { "reports/a.md": 3500, "reports/g.md": 2500 } })); write("reports/a.md", text(3500)); gitP("add", "-A");
process.env.SIZES_BASE = gitP("rev-parse", "HEAD").trim();
r = check();
ok(fails(r) && said(r, /reports-baseline\.json lists reports\/g\.md, which the base's baseline does not\. Mend: /u) && said(r, /lists reports\/a\.md at 3500 bytes, past the 3000 the base's baseline holds\. Mend: /u), "a baseline that lists a report the base's did not, or at a larger size, fails, saying its mend", r.out);
write(BASELINE, JSON.stringify({ listed: { "reports/a.md": 3000 } })); write("reports/a.md", text(3000)); fs.rmSync(path.join(p, "reports/g.md")); gitP("add", "-A");
ok(check().status === 0, "one that holds what the base's did passes", check().out);
// a malformed baseline's mend says to delete it before writing it again
write(CONFIG, config({ reports: ["reports/"] })); write(BASELINE, "{"); r = check();
ok(fails(r) && said(r, /delete it and write it again with/u), "a malformed baseline's mend says to delete it before writing it again", r.out);
write(BASELINE, JSON.stringify({ listed: { "reports/a.md": 3000 } }));
// Git can quote a changed path that the list of tracked files gives verbatim.
gitP("config", "core.quotePath", "true");
write("other/文.md", text(9000));
const answered = mark => config({ reports: ["reports/"], past: { "other/文.md": { mark, why: "every reader needs it whole" } } });
write(CONFIG, answered(9000));
gitP("add", "-A"); gitP("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-q", "-m", "the base again");
process.env.SIZES_BASE = gitP("rev-parse", "HEAD").trim();
r = check();
ok(r.status === 0 && said(r, /read by every session: none; the project's own 0\.0 of 1\.0 KB\. Past 2\.0 KB: 3 files; unanswered split questions here: 0; reports past it: 1/u)
  && !said(r, /other\/|reports\/a\.md/u), "a clean comparison counts large files without listing them or leaving an empty reading list", r.out);
write("other/文.md", text(9001));
write(CONFIG, config({ reports: ["reports/"], read: { "a.md": 1000, "core/modules/how-to-work.md": 1000 } }));
r = check();
ok(r.status === 0 && said(r, /note other\/文\.md is 9001 bytes, .*Mend: ask in what ways/u),
  "a file whose path Git would quote still gets its split question", r.out);
ok(said(r, /note core\/modules\/how-to-work\.md .*now core\/roles\/shared\/how-to-work\.md/u) && !said(r, /reports\/a\.md/u)
  && said(r, /read by every session: a\.md 0\.0 KB; .*Past 2\.0 KB: 3 files; unanswered split questions here: 1; reports past it: 1/u),
  "show the files read, keep the move, count the prompt and leave out the unchanged report", r.out);
write(CONFIG, answered(9000));
r = check();
ok(r.status === 0 && said(r, /unanswered split questions here: 0/u) && !said(r, /other\//u),
  "a changed file with an answer needs no further decision", r.out);
write(CONFIG, answered(9001));
r = check();
ok(r.status === 0 && said(r, /note other\/文\.md: this PR raises its mark .*from 9000 to 9001, so the question is asked again/u)
  && said(r, /unanswered split questions here: 0/u), "raising an answered mark still calls for review, without an unanswered question", r.out);
write("other/文.md", text(9000));

// a baseline the base holds is never deleted, and a report named like an object's own property is held like any other
fs.rmSync(path.join(p, BASELINE)); write("reports/a.md", text(9000)); write("own.md", text(50)); write("core/c.md", text(4000)); write(CONFIG, config({ reports: ["reports/"], read: { "own.md": 100, "core/c.md": 4000 }, total: 20000 })); gitP("add", "-A");
r = check();
ok(fails(r) && said(r, /reports-baseline\.json is not there, and the base's lists 1 report\(s\)\. Mend: /u) && said(r, /leaves \d+ bytes of room/u) && !said(r, /not there yet/u), "a pull request that deletes the baseline the base holds fails, saying its mend, with no note that none is there yet and the note pushed before it kept", r.out);
// where another failure and another note stand beside it, the deletion's failure drops only the note about the baseline (#1781)
write("own.md", text(500)); write("core/c.md", text(4000));
write(CONFIG, config({ reports: ["reports/"], read: { "own.md": 100, "core/c.md": 4000 }, total: 20000 })); gitP("add", "-A");
r = check();
ok(fails(r) && said(r, /own\.md is 500 bytes, past its mark of 100/u) && said(r, /reports-baseline\.json is not there, and the base's lists 1 report/u) && said(r, /leaves \d+ bytes of room/u) && !said(r, /not there yet/u), "a deleted baseline's failure leaves the other notes that stand, such as the total's room", r.out);
fs.rmSync(path.join(p, "own.md")); fs.rmSync(path.join(p, "core/c.md")); gitP("add", "-A");
write(BASELINE, JSON.stringify({ listed: {} })); write(CONFIG, config({ reports: ["constructor"] })); write("constructor", text(2500)); gitP("add", "-A");
delete process.env.SIZES_BASE;
r = check();
ok(fails(r) && said(r, /constructor is 2500 bytes, past the 2000-byte mark of a report and not in the baseline/u), "a report named like a property of every object is not taken for one the baseline lists", r.out);
// a baseline that is a link, even to a file of the project's own, is neither read nor written through
if (process.platform !== "win32") {
  write(CONFIG, config({ reports: ["reports/"] })); write("other.json", JSON.stringify({ listed: {} })); fs.rmSync(path.join(p, BASELINE), { force: true });
  fs.symlinkSync(path.join(p, "other.json"), path.join(p, BASELINE)); gitP("add", "-A");
  ok(fails(check()) && fails(check("--write-reports")) && fs.readFileSync(path.join(p, "other.json"), "utf8") === JSON.stringify({ listed: {} }), "a baseline that is a link is refused with its mend, and the file it leads to is left as it was", check().out);
}
// the core's own repository: a file in the folder a manifest at its root names is one of its own, so a report there is counted (#1475; core-itself-test.mjs)
{
  const own = configProject("reading-size-own", { core: true });
  own.write("scripts/core-path.mjs", "export {};\n"); // (the script the core's own repository alone tracks at its root)
  own.write("core-manifest.md", copied("lib/"));
  own.write("lib/big.md", text(3000));
  own.write(CONFIG, JSON.stringify({ each: 1024, read: {}, total: 1024, split: MARK, reports: ["lib/"] }));
  own.gitP("add", "-A");
  const o = own.run("reading-size.mjs", CONFIG);
  ok(/lib\/big\.md/u.test(o.out), "a report in the folder a manifest at the core's own root names is counted as one of the repository's own", o.out.slice(0, 600));
}
done("the reading-size check's mark on a report");
