// Checks that a pull request naming its line's issue closes it or names a part of it (scripts/pr-line.mjs;
// tasks/planning.md, "A pull request that completes its line's issue closes it"; #2375); run by the core's tests
// workflow (.github/workflows/tests.yml).
//
//   node tests/pr-line-test.mjs
import fs from "node:fs";
import path from "node:path";
import { lineCheck, lineMends } from "../scripts/pr-line.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { gitSync } from "../scripts/git-entry.mjs";
import { LINE_SINCE, lineAsked } from "../scripts/pr-description.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };

const before = [
  "# The queue", "", "## Milestone one (#8)", "",
  "| Issue | Who | Waits on |", "| --- | --- | --- |",
  "| #5 | rule builder | |", "| #6, #7 | builder | #5 |", "",
  "- #11 a line of a list, waits on #5",
].join("\n");
const run = (body, changed = ["scripts/x.mjs"]) => lineMends({ body, before, changed, file: "QUEUE.md" });
const fails = (body, changed) => run(body, changed).mends.length === 1;
const passes = (body, changed) => run(body, changed).mends.length === 0;

ok(fails("Builds #5. The check now reads more."), "a description that names its line's issue only as built fails");
ok(run("Builds #5.").mends[0]?.includes("\"Fixes #5\"") && run("Builds #5.").mends[0]?.includes("\"Part of #5\""), "its mend names both forms, with the issue's number");
ok(passes("Fixes #5. The check now reads more.") && passes("Closes #5.") && passes("Built by Sonnet.\r\n\r\nResolves: #5"), "GitHub's closing words pass, wherever they stand");
ok(passes("Part of #5: point 2.") && passes("part of #5") && passes("Step 2 of 3 of #5, point 1.") && passes("Step 4 of #5."), "\"Part of\" and a step of it pass, and the issue stays open");
ok(fails("Refs #5.") && fails("For #5, closing it.") && fails("#5, point 4, its second pull request."), "a reference, words that close nothing on GitHub, or a point with no \"Part of\" fail");
ok(fails("Builds #7.") && fails("Builds #11."), "every issue a row's first cell names is a line's, and so is a list's item's");
ok(passes("Builds #8.") && passes("Builds #9.") && passes("Nothing named."), "an issue no line names (a milestone's heading, one not queued) or none at all asks nothing");
ok(passes("Builds owner/other#5, and #12."), "an issue of another repository is not read as the line's");
ok(passes("Fixes #6. It lands after #5, which waits on it."), "a line's issue named in passing beside the one it closes passes");
ok(passes("Part of #6; #5's builder reads it next."), "and beside the one it names a part of");
const bug = run("Fixes #12, a bug found while building #5.");
ok(bug.mends.length === 0 && bug.notes.some(n => n.includes("#12") && n.includes("#5")), "one that closes an issue no line names builds no line: a line's issue it names is read as named in passing, and said");
ok(fails("Builds #5. Fixes #12, a bug found on the way.") && fails("Builds #5, the milestone's last line. Fixes #8."), "one that opens with its line's issue is asked of it, whatever else it closes: a bug found on the way, a milestone it ends");
ok(run("Builds #5. Fixes #12.").notes.length === 0, "and it is never said to build no line");
ok(fails("Step 3 of 3 of #5.") && fails("step 2 of 2 of #5") && passes("Step 3 of 3 of #5. Fixes #5."), "the last step completes its line's issue, so it closes it: \"Step k of k\" is no part");
ok(run("Step 3 of 3 of #5.").mends[0]?.includes("last step"), "and the mend says the last step writes \"Fixes\"");
ok(passes("Queues #13 and takes out #5's closed line.", ["QUEUE.md"]) && run("Takes out #5.", ["QUEUE.md"]).notes.length === 1, "one that changes the progress file alone builds no line, and says so");
ok(fails("Builds #5, and takes out its line.", ["QUEUE.md", "scripts/x.mjs"]), "one that changes it and more is asked");
ok(fails("Builds #5.", null) && fails("Builds #5.", []), "where the changed paths cannot be read, or none, it is asked");
ok(lineMends({ body: "Builds #5.", before, changed: [], file: "QUEUE.md", at: "core/" }).mends[0].includes("(core/tasks/planning.md)"), "a mend points to the module where the copy holds it");

// ---- what the description check does of it (lineCheck): the changed paths read from git, the merge against its base ----
const tmp = scratchDir("pr-line-test-");
const git = (...a) => { const r = gitSync(["-c", "user.name=test", "-c", "user.email=test@example.invalid", ...a], { cwd: tmp, encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr); };
git("init", "-q");
fs.writeFileSync(path.join(tmp, "QUEUE.md"), before);
git("add", "-A"); git("commit", "-qm", "base");
fs.writeFileSync(path.join(tmp, "QUEUE.md"), `${before}\n| #13 | builder | |\n`);
git("commit", "-qam", "queue-only");
const takes = { before, file: "QUEUE.md", manifest: "Floor: whole. Modules: all.\n" };
const leaves = { ...takes, manifest: "Floor: whole. Modules: `a.md`.\nNot taken: `planning.md` (no queue planned here).\n" };
const check = (queue, more = {}) => lineCheck({ asked: true, why: "", queue, at: "core/", body: "Builds #5.", dir: tmp, ...more });
ok(check(takes).mends?.length === 0 && check(takes).notes.length === 1, "the paths are read from git: a merge that changes the progress file alone passes");
fs.writeFileSync(path.join(tmp, "x.mjs"), "");
git("add", "-A"); git("commit", "-qm", "and more");
ok(check(takes).mends?.length === 1, "and one that changes more is asked");
ok(check(leaves).line?.includes("leaves planning.md out"), "a project whose manifest leaves planning.md out is asked nothing");
ok(check(null).line?.includes("could not be read against its base") && check(takes, { asked: false, why: "opened before" }).line?.endsWith("opened before"), "a base that cannot be read, or a pull request the check is not asked of, is asked nothing and says why");

const holds = "export const LINE_SINCE = \"x\";";
ok(lineAsked(LINE_SINCE, holds) && lineAsked("2026-12-31T00:00:00Z", holds), "asked of a pull request opened on or after the day, its base's copy holding it");
ok(!lineAsked("2026-12-08T23:59:59Z", holds) && !lineAsked("2026-12-31T00:00:00Z", "an older copy") && !lineAsked("2026-12-31T00:00:00Z", null), "not of one opened before, nor one whose base's copy lacked it or could not be read");

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
