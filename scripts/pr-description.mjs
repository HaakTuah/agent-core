// The description check ("Each PR has the headings" in tasks/reviews.md), for every project that takes the core, on every
// PR that is not a draft: it fails a description without a heading for each part the project names, by default "What
// the owner can try" and "Readings taken". A part is there when a line of the description is a heading (one to six #)
// that starts with its words, whatever the case, with no letter or digit right after them and whatever marks before
// them: "### Readings taken (the unsure first)" and "## **Readings taken**" count. It reads headings by those lines alone, so
// such a line counts inside a code block or a comment too: it catches the heading forgotten, which is what happens, and
// not the one faked, which a review sees. Where nothing was open, the heading stands with "None" under it, and where
// the project's report is a file of its own, with where that file is, so the check never guesses whether something
// was. It holds that the parts are there, not that they are true or whole: that stays with the reviews. Dependabot's
// own PRs are not asked (the workflow leaves them out by their author).
// Last line: yes
// Done: Refuse a description missing an applicable heading or line, including the required modules on "Read for it:",
// a speed comparison missing paired figures, or a wrong byte count in the forms checked below.
// It asks too the line that says what it waits on ("Nothing waits silently" in roles/shared/work-flow.md; core archive 218), in one
// of the forms waitsOn reads, as the scheduled look reads it (look.mjs, beside this file), of a pull request opened
// (PR_CREATED) on or after WAITS_SINCE where the copy on its base (BASE_SHA) already held it then: the newest commit
// from before then that changed this file there, as GitHub's API gives them through gh (GH_TOKEN, GITHUB_REPOSITORY),
// holds the line. Where any of it cannot be read, or the base's copy has not gained it (a sync's
// own pull request), nothing is asked, so a pull request that stood before the line came is never turned red by it;
// and the run says so where the base or the repository is out of form or no time was given, and fails a time given in
// none of GitHub's form (whole seconds and a Z, never milliseconds), so that no run passes on lines it never asked (#1855).
// It asks in the same way, of a pull request opened since the copy on its base held READS_SINCE, the line that lists
// what its changed paths called for ("One script says what to read" in tasks/tools.md; core archive 234; #304): each
// file the reading script (reading.mjs, beside this file) gives for the paths the pull request changes, read from git
// as the merge commit against its first parent, the base, stands in backticks on the description's line "Read for
// it:". A renamed file counts by both its names, and the paths of the core's copy, in a project, by neither: a sync
// moves them, and the core's own pull request held them to their reading. A pull request whose paths call for nothing
// needs no line, and where the change cannot be read (a checkout without the base) nothing is asked. The kinds a
// project gives its own paths (its reading config) are read as the base holds them. An incomplete
// map warns without excusing known requirements or preventing a repair.
// It asks in the same way, of a pull request opened since the copy on its base held DONE_SINCE, how done will be judged
// (tasks/done-when.md; #305): a feature's issue it adds to the *progress file* has the heading "Done when", lines the
// description holds are in the form, and one that closes a feature's issue says what it ran and saw for each line, as
// done-when.mjs, beside this file, reads them, at most a dozen items read through gh; one it cannot read is asked
// nothing. And, of one opened since the copy on its base held PLAN_SINCE, the milestones of the *progress file*
// (tasks/planning.md; #322), as milestones.mjs, beside this file, reads them, where the manifest takes that module;
// and, of one opened since the copy on its base held OUTLINE_SINCE that adds the first milestone's heading, the form of
// a queue planned from an outline, as outline.mjs reads it (pr-outline.mjs; #325; #1867, point 1).
// It asks in the same way, of a pull request opened since the copy on its base held COST_SINCE, the line the cost script
// prints (session-cost.mjs, beside this file), or in its place the mark NO_COST, so that a line left out by the rule can
// be told from one forgotten ("An exemption leaves a mark" in tasks/reviews.md; #302). And where the part
// "What holds it" is asked and holds more than "None" and lines "Reads from:", of a pull request opened since the copy
// on its base held
// NUMBER_SINCE, a line under it that names a rule's number in its form ("Number: findings; outcome: robust";
// outcomes.mjs's NUMBER; #303), and, in the core's own repository since ENTRIES_SINCE, such lines in step with the
// entries of scripts/holders/ whose number the pull request adds or changes (#1138, part 3). And, since YES_SINCE, the owner's yes where the core's floor or review guidelines change
// (owner-yes.mjs, beside this file; #549), save of a file whose change only follows files it moves (path-only.mjs;
// #886, point 1) or that the design check states keeps its meaning (meaning-kept.mjs; #886, point 2). The same paths
// before exemptions tell whether the owner's guide needs an update or explanation (pr-form.mjs, #831).
// And, of one opened since the copy on its base held REASONS_SINCE that adds a
// line under the manifest's "Differences" (read from git, the merge commit against its base), the line "Reasons read:"
// (setup/rules/updates.md, "A question or difference about a rule of the core starts from its reasons"; #756). A line asked
// for passes where it begins in its form, whatever follows it (#750, point 4).
// And, of one opened since the copy on its base held CHANGED_SINCE, each test file it leaves with fewer lines that
// assert, or in which it skips a case, named on the line weakened.mjs, beside this file, asks, and each whose
// assertions it only changes listed for the reviewer (#307). And, of one opened since the copy on its base held
// HEAD_SINCE, that its description names no archive key its head's archive does not hold and leaves no placeholder in
// ("No description left untrue" in roles/shared/how-to-work.md; #1136). And, of any, that each line "Taken as obvious:"
// links a comment and stands in no pull request that changes a file asking the owner's yes (pr-obvious.mjs; #1632).
// And, in the core's own repository, of one opened since the copy on its base held FORM_SINCE, a line "Reading only:"
// under "What holds it" for each rule it adds or changes held by reading alone without "noCheck" (pr-form.mjs), and,
// since READS_FROM_SINCE, the line "Reads from:" where that part names a file of a check it adds or changes (#593,
// point 11). Since FIGURES_SINCE it also checks exact byte counts in the forms pr-figures.mjs reads (#1968). These
// four of the core's own repository fail there where its base is not in the checkout (pr-form.mjs's ownLines; #1708).
// And, of one opened since the copy on its base held BUGS_SINCE that closes an issue labelled `bug`, the lines of a
// bug's mend (pr-bugs.mjs; tasks/bugs.md; #308). And, of one opened since the copy on its base held LINE_SINCE that
// names its line's issue, that it closes it or names a part of it (pr-line.mjs; tasks/planning.md; #2375).
// Since SPEED_SINCE it asks a comparison table of a change made for speed (pr-speed.mjs; #1840).
// Since FOLLOW_UP_SINCE it asks for an issue beside an explicit follow-up (pr-follow-ups.mjs; #1992).
// Each line's check stands in a file beside this one (#888), read alone by whoever changes it, and is exported from here: the
// line "Waits on:" in pr-waits.mjs, the cost line in pr-cost.mjs, the rule's number in pr-number.mjs, "Read for it:" in
// pr-reads.mjs, "Reasons read:" in pr-reasons.mjs, "Taken as obvious:" in pr-obvious.mjs, "Reading only:" in pr-form.mjs, a bug's lines in pr-bugs.mjs, its line's issue in pr-line.mjs, a queue planned from an outline in pr-outline.mjs, what the description names that its head does not hold in pr-head.mjs; this file holds the parts, the days from which each line is asked and
// the run that asks them.
// Reads only: the description comes in PR_BODY, never on the command line; gh, git, Marked and Node's own modules. Run by the
// description workflow (.github/workflows/pr-description.yml).
//
//   PR_BODY="$(...)" PR_CREATED="..." node core/scripts/pr-description.mjs ["Part one|Part two"]
//   PR_BODY="$(...)" node core/scripts/pr-description.mjs "+Part three"     the two, and that one as well
import { spawnSync } from "node:child_process";
import { CORE } from "./core-address.mjs";
import { corePath, readCore } from "./core-path.mjs";
import { descriptionFailures, doneMends, itemOwner, queueAt, readItem, takesIt } from "./done-when.mjs";
import { isPart, milestoneMends } from "./milestones.mjs";
import { asking, coreAtBase, issuesOf, textsOf, yesOf } from "./owner-yes.mjs";
import { numberOf, statedWhole } from "./meaning-kept.mjs";
import { proven } from "./path-only.mjs";
import { leftOut, lineMend, pathIn, textOf, whole } from "./reading.mjs";
import { changedMend, configAt, plain, testsChanged } from "./weakened.mjs";
import { bugCheck, said } from "./pr-bugs.mjs";
import { followUpMends } from "./pr-follow-ups.mjs";
import { lineCheck } from "./pr-line.mjs";
import { speedCheck } from "./pr-speed.mjs";
import { outlineCheck } from "./pr-outline.mjs";
import { NO_COST, costMend } from "./pr-cost.mjs";
import { headMends, headOf } from "./pr-head.mjs";
import { HEADING, HOLDS, entriesChanged, entriesMend, numberMend } from "./pr-number.mjs";
import { calledFor, coreHere, readingFor } from "./pr-reads.mjs";
import { MANIFEST_MAX, REASONS, UNREADABLE, differencesAdded, reasonsMend } from "./pr-reasons.mjs";
import { OBVIOUS, obviousLines, obviousMend } from "./pr-obvious.mjs";
import { BASE_FORM, HOST_TIME, WAITS, heldAt, hostTime, outOfForm, repoInForm, waitsMend, waitsOn } from "./pr-waits.mjs";
import { asText, logged, opener, parseBounded, reportRules } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { guardProcess } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

// (what each line's check holds, exported from here as before they were split)
export { HOLDS, entriesChanged, entriesMend, calledFor, headMends, MANIFEST_MAX, NO_COST, OBVIOUS, REASONS, UNREADABLE, WAITS, costMend, differencesAdded, heldAt, numberMend, obviousMend, reasonsMend, waitsMend, waitsOn };
export const WAITS_SINCE = "2026-11-16T00:00:00Z";
// The day from which the line "Read for it:" is asked, of a pull request opened since the copy on its base held this.
export const READS_SINCE = "2026-11-16T00:00:00Z";
// The day from which how done will be judged is asked (tasks/done-when.md; #305), as the two lines above are.
export const DONE_SINCE = "2026-11-17T00:00:00Z";
// The day from which a description is asked its cost line or the mark that says the script printed none ("An exemption
// leaves a mark" in roles/shared/work-flow.md; #302), as the lines above are.
export const COST_SINCE = "2026-11-17T00:00:00Z";
// The day from which the part "What holds it" is asked the number of each rule it names (core-changes/holders.md of the core, "Every
// rule says what holds it"; #303), as the lines above are.
export const NUMBER_SINCE = "2026-11-17T00:00:00Z";
// The day from which, in the core's own repository, the lines "Number:" under "What holds it" are asked to be in step
// with the entries of scripts/holders/ whose number the pull request adds or changes (pr-number.mjs's entriesMend;
// #1138, part 3), as the lines above are.
export const ENTRIES_SINCE = "2026-11-26T00:00:00Z";
// The day from which a description names, on weakened.mjs's line, each test file the pull request leaves with fewer
// lines that assert, or in which it skips a case (tasks/test-strength.md, "A test taken out or weakened is said"; #307), as
// the lines above are.
export const CHANGED_SINCE = "2026-11-18T00:00:00Z";

// The day from which a pull request that adds a difference is asked the line REASONS (#756), as the lines above are.
export const REASONS_SINCE = "2026-11-19T00:00:00Z";

// The day from which the owner's yes is asked of a pull request that changes the floor or the review guidelines
// (owner-yes.mjs, beside this file; #549), as the lines above are.
export const YES_SINCE = "2026-11-18T00:00:00Z";

// The day from which, in the core's own repository, a rule a pull request adds or changes that a reading alone holds is
// asked its line "Reading only:" (pr-form.mjs, beside this file; #896, part 1), as the lines above are.
export const FORM_SINCE = "2026-11-29T00:00:00Z";
// The day from which, in the core's own repository, a pull request whose part "What holds it" names a file of a check
// it adds or changes is asked the line "Reads from:" (pr-form.mjs; #593, point 11), as the lines above are, and whether
// it is asked.
export const READS_FROM_SINCE = "2026-12-06T00:00:00Z";
export const readsFromAsked = (created, then) => String(created) >= READS_FROM_SINCE && Boolean(then?.includes("export const READS_FROM_SINCE"));

// The day from which exact byte counts are read in the core's own repository, as above.
export const FIGURES_SINCE = "2026-12-12T00:00:00Z";
export const figuresAsked = (created, then) => String(created) >= FIGURES_SINCE && Boolean(then?.includes("export const FIGURES_SINCE"));

// The day from which a description is asked to name no archive key its head does not hold and to leave no placeholder
// in (pr-head.mjs, beside this file; #1136), as the lines above are, and whether it is asked.
export const HEAD_SINCE = "2026-11-23T00:00:00Z";
export const headAsked = (created, then) => String(created) >= HEAD_SINCE && Boolean(then?.includes("export const HEAD_SINCE"));

// Whether it is asked of a pull request opened at `created` (as GitHub gives it), `then` the copy on its base when it
// opened, or null where that could not be read: only where both are on or after the day it came.
export const doneAsked = (created, then) => String(created) >= DONE_SINCE && Boolean(then?.includes("export const DONE_SINCE"));
// The day from which the milestones are asked (tasks/planning.md; #322), in the same way.
export const PLAN_SINCE = "2026-11-17T00:00:00Z";
export const planAsked = (created, then) => String(created) >= PLAN_SINCE && Boolean(then?.includes("export const PLAN_SINCE"));
// The day from which the lines a pull request that closes a bug asks are asked (pr-bugs.mjs; tasks/bugs.md; #308), in
// the same way.
export const BUGS_SINCE = "2026-11-30T00:00:00Z";
export const bugsAsked = (created, then) => String(created) >= BUGS_SINCE && Boolean(then?.includes("export const BUGS_SINCE"));
// The day from which the form of a queue planned from an outline is asked of the pull request that adds the first
// milestone's heading (pr-outline.mjs; #1867, point 1), in the same way.
export const OUTLINE_SINCE = "2026-12-01T00:00:00Z";
export const outlineAsked = (created, then) => String(created) >= OUTLINE_SINCE && Boolean(then?.includes("export const OUTLINE_SINCE"));
// The day from which a pull request that names its line's issue is asked to close it or name a part of it (pr-line.mjs;
// #2375), in the same way.
export const LINE_SINCE = "2026-12-09T00:00:00Z";
export const lineAsked = (created, then) => String(created) >= LINE_SINCE && Boolean(then?.includes("export const LINE_SINCE"));

// The day from which the table of a change made for speed is asked (#1840), in the same way.
export const SPEED_SINCE = "2026-12-17T00:00:00Z";
export const speedAsked = (created, then) => String(created) >= SPEED_SINCE && Boolean(then?.includes("export const SPEED_SINCE"));

export const FOLLOW_UP_SINCE = "2026-12-20T00:00:00Z";

// Only the event's hardening label asks for the kind of weakness (floor rule 9, #1527).
export const HARDENING_SINCE = "2026-12-17T00:00:00Z";

// Only the merge's first parent supplies the project's path and module choices (#455). The event base
// identifies the history read through the API, never a local revision to try when the parent is missing (#1231).
const ROOT_COPY = "scripts/pr-description.mjs";
const fixedRoot = (repo, file) => repo === CORE && file === ROOT_COPY;
function baseCopy(dir, base = "", repo = "") {
  const read = (...args) => {
    const r = gitSync(args, { cwd: dir, encoding: "utf8", maxBuffer: MANIFEST_MAX });
    return r.status === 0 && !r.error ? r.stdout : null;
  };
  const entry = path => read("ls-tree", "-z", "HEAD^1", "--", path);
  const regular = row => /^100(?:644|755) blob /u.test(row ?? "");
  const held = entry("core-manifest.md");
  const manifest = regular(held) ? read("show", "HEAD^1:core-manifest.md") : null;
  if (held !== "" && manifest === null) return { manifest, file: null, problem: "The first parent or its manifest could not be read" };
  const prefix = manifest === null ? "" : pathIn(manifest), file = prefix + ROOT_COPY;
  // Keep the candidate for positive checks. A guessed default or a file in another repository's
  // submodule cannot establish that this repository's history excuses a line.
  let problem = null;
  if (manifest !== null && readCore(manifest).path !== prefix) problem = "The base manifest gives no single valid path";
  else if (!regular(entry(file))) problem = "The first parent does not show a tracked script here, as when a submodule carries it";
  // The core itself has a fixed root path. A project's copy can move between the two revisions.
  else if (!fixedRoot(repo, file) && read("rev-parse", "--verify", "HEAD^1")?.trim() !== base) problem = "The first parent could not be matched to the event base";
  return { manifest, file, problem };
}
export const copyAtBase = dir => baseCopy(dir).file;

// A short page without an earlier change establishes absence only at the core's fixed root.
// A project may have moved its copy or imported a library from a submodule after opening.
function openingCopy(repo, base, file, created, gh) {
  const page = parseBounded(gh(`repos/${repo}/commits?path=${file}&sha=${base}&per_page=100`));
  if (!Array.isArray(page) || page.length > 100) return null;
  // Newest first: only dates through the first match and that match's hash affect the choice.
  for (const row of page) {
    const date = row?.commit?.committer?.date;
    if (typeof date !== "string" || !HOST_TIME.test(date) || hostTime(date) !== date) return null;
    if (date > created) continue;
    if (typeof row.sha !== "string" || !BASE_FORM.test(row.sha)) return null;
    return openingText(parseBounded(gh(`repos/${repo}/contents/${file}?ref=${row.sha}`)));
  }
  return page.length < 100 && fixedRoot(repo, file) ? "" : null;
}

function openingText({ content, encoding, size }) {
  if (typeof content !== "string" || (encoding !== undefined && encoding !== "base64")) return null;
  // Buffer accepts partial base64. Only a complete, readable file can establish an exemption.
  const bytes = Buffer.from(content, "base64");
  if (bytes.toString("base64") !== content.replace(/\r?\n/gu, "") || (size !== undefined && size !== bytes.length)) return null;
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes).trim() || null;
}

export const PARTS = ["What the owner can try", "Readings taken"];

// The parts an argument asks for: its own, separated by |, in place of the two; led by a +, added to the two (so a
// caller that wants one more never writes the two a second time); empty or left out, the two.
export function asked(arg) {
  const text = String(arg ?? "").trim();
  const own = text.replace(/^\+/u, "").split("|").map(p => p.trim()).filter(Boolean);
  if (!own.length) return PARTS;
  return text.startsWith("+") ? [...PARTS, ...own.filter(p => !PARTS.includes(p))] : own;
}

// The parts, of those asked for, that the description has no heading for.
export function missing(body, parts = PARTS) {
  // a heading's words: what follows the #, read as milestones.mjs, beside this file, reads a part's heading
  const headings = textOf(body).split(/\r\n|\r|\n/u).map(line => HEADING.exec(line)?.[1]).filter(Boolean);
  return parts.filter(part => !headings.some(h => isPart(h, part)));
}

// The warning for items the run read only in part or could not read at all (as on a private repository every
// issue, since the core's job asks `contents: read` alone, which an older caller grants: #2289), never passed in silence
// (#2275); null where it read each one, or none. `seen` maps each item to what it read, null where it could not.
export function unreadWarning(seen) {
  const unread = [...seen].filter(([, got]) => got === null).map(([item]) => item);
  const partial = [...seen].filter(([, got]) => got?.body === null || got?.labelsIncomplete).map(([item]) => item);
  if (partial.length) return `${opener("warning")}${logged(ownMend`The description check could not read these items in full: ${[...unread, ...partial].join(", ")}. Only verified fields were checked. Mend: the reviewer checks each item's labels and current text against the description`)}`;
  return unread.length ? `${opener("warning")}${logged(ownMend`The description check could not read these items the description names, so it asked nothing of them: ${unread.join(", ")}. On a private repository its token, which reads contents alone, is shown no issue, and an issue that is not there reads the same. Mend: none in a session; the pull request's reviewer reads each of them against the description`)}` : null;
}

if (guard(import.meta.url)) {
  const parts = asked(process.argv[2]);
  const absent = missing(process.env.PR_BODY, parts);
  for (const part of absent) console.log(ownMend`FAIL the description has no heading "${part}". Mend: add "## ${part}" with what belongs under it ("None" where there is nothing; where a report in a file holds it, that file), and run the check again`);
  console.log(`${absent.length ? "FAIL" : "ok  "} the description's parts: ${absent.length} of ${parts.length} missing${absent.length ? ownMend`. Mend: add each heading above as it says` : ""}`);
  // (each line asked only of a pull request opened since the copy on its base gained it)
  const created = String(process.env.PR_CREATED ?? ""), base = String(process.env.BASE_SHA ?? ""), repo = String(process.env.GITHUB_REPOSITORY ?? "");
  const { mends, keys, fail } = descriptionFailures(), holds = "core-changes/holders.md: Every rule says what holds it";
  const description = "roles/shared/how-to-work.md: No description left untrue";
  const append = group => { mends.push(...group.mends); keys.push(...group.keys); };
  if (HOST_TIME.test(created) && created >= WAITS_SINCE && BASE_FORM.test(base) && repoInForm(repo)) {
    const { file, manifest, problem } = baseCopy(".", base, repo);
    const gh = (...a) => { const r = spawnSync("gh", ["api", ...a], { encoding: "utf8", maxBuffer: 1 << 24 }); if (r.status !== 0) throw new Error("no answer"); return r.stdout; };
    // the copy as it stood when the pull request opened, read once
    let then = null;
    // Keep positive checks from the root history, but grant no exemption on a guessed path.
    try { then = openingCopy(repo, base, file ?? ROOT_COPY, created, gh); } catch { then = null; }
    const why = "the copy on its base did not hold it when the pull request opened";
    const unverified = [], uncompared = [];
    const omitted = manifest !== null ? leftOut(manifest) : null;
    const report = (since, name, line, module, missingChange = false) => {
      if (created < since) return;
      if (missingChange && omitted?.has(module)) return;
      if (missingChange) uncompared.push(name);
      else if (then !== null && !problem) console.log(line);
      else if (!module || !omitted?.has(module)) unverified.push(name);
    };
    const skip = (since, name, status = "is not asked", module) => report(since, name, `ok   ${name} ${status} here: ${why}`, module);
    // (where the core lies at the head, read once; where it cannot be read there, a failure, so that no line below that
    // reads it passes as not asked: pr-reads.mjs)
    const here = coreHere(process.cwd());
    if (here.mend) mends.push(here.mend); // The failed location read can affect several rules.
    if (then?.includes("export const WAITS_SINCE")) { const mend = waitsMend(process.env.PR_BODY); if (mend) fail("roles/shared/work-flow.md: Nothing waits silently", mend); }
    else skip(WAITS_SINCE, `the line "${WAITS}"`);
    if (created >= FOLLOW_UP_SINCE && then?.includes("export const FOLLOW_UP_SINCE")) {
      fail("roles/shared/inbox.md: Bugs don't wait", ...followUpMends(process.env.PR_BODY));
    } else skip(FOLLOW_UP_SINCE, "follow-up issues", "are not asked");
    if (process.env.PR_HARDENING === "true") {
      if (created < HARDENING_SINCE || !then?.includes("export const HARDENING_SINCE")) skip(HARDENING_SINCE, 'the line "Hardens against:"');
      else if (!said(process.env.PR_BODY, "Hardens against:")) fail("floor/topics/weaknesses.md: A weakness fixed twice is fixed at its root",
        ownMend`the description of this pull request labelled hardening lacks a kind of weakness. Mend: add a line "Hardens against: <kind>" in the same general words the pull request uses, never how to attack it`);
    }
    if (created >= READS_SINCE && then?.includes("export const READS_SINCE")) {
      const { called, warning } = readingFor(process.cwd());
      if (warning) console.log(opener("warning") + logged(warning));
      if (called === null) uncompared.push("the line that lists what the changed paths call for");
      else {
        const mend = lineMend(process.env.PR_BODY, called, `node ${here.at ?? ""}scripts/reading.mjs builder --changed --line`);
        if (mend) fail("roles/builder.md: Read by task, twice", mend);
        else if (!warning) console.log(`ok   the description lists what its changed paths call for (${called.length} file${called.length === 1 ? "" : "s"})`);
      }
    } else skip(READS_SINCE, "the line that lists what the changed paths call for");
    const bugs = bugsAsked(created, then), outlined = outlineAsked(created, then), lined = lineAsked(created, then), speed = speedAsked(created, then);
    const at = here.at ?? "", queue = doneAsked(created, then) || planAsked(created, then) || bugs || outlined || lined || speed ? queueAt(process.cwd(), at) : null;
    // (one read of each item for every check, so that none is read twice and a run reads a dozen at most between them)
    const owner = queue ? itemOwner(queue.manifest, at, repo) : null, seen = new Map();
    const read = item => { if (!seen.has(item)) seen.set(item, readItem(repo, item, ".", owner)); return seen.get(item); };
    if (!doneAsked(created, then)) skip(DONE_SINCE, "how done will be judged", "is not asked", "done-when.md");
    else if (queue ? !takesIt(queue.manifest, at) : omitted?.has("done-when.md")) console.log("ok   how done will be judged is not asked here: the manifest leaves done-when.md out");
    else if (queue) {
      const done = doneMends({ body: process.env.PR_BODY, queue, read, at });
      for (const note of done.notes) console.log(`ok   ${note}`);
      if (done.mends.length) append(done);
      else console.log("ok   how done will be judged: the entries this pull request queues or closes are in the form, and proved");
    } else uncompared.push("how done will be judged");
    if (!planAsked(created, then)) skip(PLAN_SINCE, "the milestones", "are not asked", "planning.md");
    else if (queue ? !takesIt(queue.manifest, at, "planning.md") : omitted?.has("planning.md")) console.log("ok   the milestones are not asked here: the manifest leaves planning.md out");
    else if (queue) {
      const plan = milestoneMends({ body: process.env.PR_BODY, queue, read, at, already: new Set(seen.keys()) });
      for (const note of plan.notes) console.log(`ok   ${note}`);
      if (plan.mends.length) append(plan);
      else console.log("ok   the milestones of the progress file are in their form, and each one reached is named");
    } else uncompared.push("the milestones");
    const outline = outlineCheck({ asked: outlined, why, queue, at, read, already: new Set(seen.keys()), dir: process.cwd() });
    if (outline.line) report(OUTLINE_SINCE, "the form of a queue planned from an outline", `ok   ${outline.line}`, "planning.md", outlined && !queue);
    else {
      for (const note of outline.notes) console.log(`ok   ${note}`);
      if (outline.mends.length) append(outline);
      else console.log("ok   the queue planned from an outline: the purpose page, the first milestone and its tasks are in their form");
    }
    const checkTests = created >= CHANGED_SINCE && then?.includes("export const CHANGED_SINCE");
    const config = checkTests || (bugs && queue && takesIt(queue.manifest, at, "bugs.md")) ? configAt() : null;
    const bug = bugCheck({ asked: bugs, why, queue, at, body: process.env.PR_BODY, read, dir: process.cwd(), config });
    if (bug.line) report(BUGS_SINCE, "the lines of a bug's mend", `ok   ${bug.line}`, "bugs.md", bugs && !queue);
    else {
      for (const note of bug.notes) console.log(`ok   ${note}`);
      if (bug.unreadTests && config?.tests.length !== 0) uncompared.push("the test for the bug it closes");
      if (bug.mends.length) append(bug);
      else if (!bug.unreadTests) console.log(bug.bugs.length ? "ok   the bug it closes: the lines of tasks/bugs.md are there" : "ok   it closes no issue labelled `bug`");
    }
    const line = lineCheck({ asked: lined, why, queue, at, body: process.env.PR_BODY, dir: process.cwd() });
    if (line.line) report(LINE_SINCE, "what it says of its line's issue", `ok   ${line.line}`, "planning.md", lined && !queue);
    else {
      for (const note of line.notes) console.log(`ok   ${note}`);
      if (line.mends.length) fail("tasks/planning.md: A pull request that completes its line's issue closes it", ...line.mends);
      else console.log("ok   its line's issue: closed or named as a part, or none named");
    }
    const proof = await speedCheck({ asked: speed, why, queue, at, body: process.env.PR_BODY, read, already: seen });
    append(proof);
    if (proof.line) report(SPEED_SINCE, "the speed comparison", proof.line, "keeps-working.md", speed && !queue);
    const unread = unreadWarning(seen);
    if (unread) console.log(unread);
    if (created >= COST_SINCE && then?.includes("export const COST_SINCE")) { const mend = costMend(process.env.PR_BODY); if (mend) fail("tasks/reviews.md: An exemption leaves a mark", mend); else console.log("ok   the description has its cost line, or the mark that the script printed none"); }
    else skip(COST_SINCE, "the cost line or its mark");
    if (checkTests) {
      const found = testsChanged(process.cwd(), "HEAD^1", config);
      if (found === null) {
        if (config?.tests.length === 0) console.log("ok   the tests this pull request edits are not asked here: the shape check's config at the base names no tests");
        else uncompared.push("the tests this pull request edits");
      } else {
        // (each file whose assertions are only changed is listed for the reviewer, and asks nothing: one made stricter is no worse)
        for (const f of found.filter(f => !f.weaker)) console.log(`ok   for the reviewer: ${plain(f.file)} has ${f.asserts.length} line${f.asserts.length === 1 ? "" : "s"} that assert changed, none fewer`);
        const mend = changedMend(process.env.PR_BODY, found, `node ${here.at ?? ""}scripts/weakened.mjs`);
        if (mend) fail("tasks/test-strength.md: A test taken out or weakened is said", mend); else console.log(`ok   the description names each test file this pull request leaves with fewer lines that assert, or in which it skips a case (${found.filter(f => f.weaker).length})`);
      }
    } else skip(CHANGED_SINCE, "the tests this pull request edits", "are not asked");
    // (asked only where the part is, which is where the rules change)
    if (parts.includes(HOLDS) && created >= NUMBER_SINCE && then?.includes("export const NUMBER_SINCE")) { const mend = numberMend(process.env.PR_BODY); if (mend) fail(holds, mend); else console.log(`ok   the part "${HOLDS}" names a rule's number, or "None"`); }
    else if (parts.includes(HOLDS)) skip(NUMBER_SINCE, `the number under "${HOLDS}"`);
    // (the core's own repository alone, read from its base: pr-form.mjs's ownLines; the lines "Reading only:" and "Reads
    // from:" whatever parts are asked, since its AGENTS.md and core-changes/ hold rules too, and a description may give
    // the part where the workflow asks none)
    const own = { entries: parts.includes(HOLDS) && created >= ENTRIES_SINCE && Boolean(then?.includes("export const ENTRIES_SINCE")), form: created >= FORM_SINCE && Boolean(then?.includes("export const FORM_SINCE")),
      readsFrom: readsFromAsked(created, then), figures: figuresAsked(created, then) };
    // A declared copy may be missing. Only a confirmed non-root location excludes core duties.
    const baseAt = coreAtBase(process.cwd());
    if (!baseAt) {
      if (parts.includes(HOLDS) && !own.entries) skip(ENTRIES_SINCE, 'the lines "Number:"', "are not held to the entries");
      if (!own.form) skip(FORM_SINCE, 'the line "Reading only:"');
      if (!own.readsFrom) skip(READS_FROM_SINCE, 'the line "Reads from:"');
      if (!own.figures) skip(FIGURES_SINCE, "the byte counts", "are not asked");
    }
    if (own.entries || own.form || own.readsFrom || own.figures) {
      const { ownLines } = await import("./pr-form.mjs"), r = ownLines(process.cwd(), process.env.PR_BODY, own);
      append(r);
      if (baseAt === null && r.said.length) uncompared.push("whether the core's own description checks apply");
      else for (const l of r.said) console.log(l);
    }
    if (created >= REASONS_SINCE && then?.includes("export const REASONS_SINCE")) {
      const added = differencesAdded(process.cwd()), mend = added === null ? null : reasonsMend(process.env.PR_BODY, added, here.at ?? "core/");
      if (mend) fail("setup/rules/updates.md: A question or difference about a rule of the core starts from its reasons", mend);
      else if (added === null) uncompared.push(`the line "${REASONS}"`);
      else console.log(added.length ? `ok   the description says the reasons read for the difference it adds` : `ok   the line "${REASONS}" is not asked here: no line is added under the manifest's "Differences"`);
    } else skip(REASONS_SINCE, `the line "${REASONS}"`);
    if (headAsked(created, then)) { const head = headOf(process.env.PR_BODY, here.at); for (const line of head.oks) console.log(`ok   ${line}`); fail(description, ...head.mends); }
    else skip(HEAD_SINCE, "the archive keys and placeholders of the description", "are not asked");
    let paths = null;
    const askYes = created >= YES_SINCE && then?.includes("export const YES_SINCE");
    if (askYes || parts.includes(HOLDS)) {
      const diff = whole(gitSync(["diff", "--name-only", "--no-renames", "-z", "HEAD^1", "HEAD"], { encoding: "utf8", maxBuffer: 1 << 26 }));
      paths = diff !== null && baseAt !== null ? asking(diff.split("\0").filter(Boolean), baseAt) : null;
      if (paths === null && !baseAt) uncompared.push("the owner's guide");
      if (paths?.length) {
        const { guideMend } = await import("./pr-form.mjs"), mend = guideMend(process.env.PR_BODY, paths);
        if (mend) fail(description, mend);
      }
    }
    if (askYes) {
      if (paths === null) {
        if (!baseAt) uncompared.push("the owner's yes");
      } else {
        // (a file whose change only follows files the pull request moves asks no yes: path-only.mjs; #886, point 1)
        const follow = paths.length ? proven(process.cwd(), "HEAD^1", "HEAD", paths) : [], left = paths.filter(p => !follow.includes(p));
        // (each path as text alone, the pull request's to name; #1348)
        if (follow.length) console.log(`ok   the owner's yes is not asked of ${asText(follow.join(", "))}: only paths that follow files the pull request moves`);
        // (nor one the design check states keeps its meaning, at the head's text: meaning-kept.mjs; #886, point 2)
        const design = statedWhole({ cwd: process.cwd(), repo, number: numberOf(process.env.GITHUB_REF), asked: left }), kept = design.paths, rest = left.filter(p => !kept.includes(p));
        if (kept.length) console.log(`ok   the owner's yes is not asked of ${asText(kept.join(", "))}: the design check states that its meaning is unchanged`);
        // A path already explained above still counts as a change to the floor or guidelines.
        if (rest.length || !paths.length) {
          const issues = issuesOf(process.env.PR_BODY), got = rest.length && issues.length ? textsOf(repo, issues) : { texts: [], read: true, refused: [] };
          // (what the host did not answer, of either read, fails where no quote is found: a read less than whole shows)
          const yes = yesOf({ paths: rest, body: process.env.PR_BODY, ...got, proofChanged: design.proofChanged, reviewLimit: design.reviewLimit,
            refused: [...design.refused, ...got.refused] });
          if (!yes.mend) console.log(`ok   ${yes.note}`);
          else if (yes.unverified) mends.push(yes.mend);
          else fail("floor/topics/protected-files.md: The owner's yes in the PR", yes.mend);
        }
      }
    } else if (!baseAt && paths?.length !== 0) skip(YES_SINCE, "the owner's yes");
    const obvious = obviousMend(process.env.PR_BODY, askYes ? paths : null);
    if (obvious) fail("roles/stand-in.md: A yes whose answer is obvious is taken, not asked", obvious);
    else if ((!askYes || paths === null) && obviousLines(process.env.PR_BODY).length) {
      console.log(`ok   each line "${OBVIOUS}" links a comment`);
      const approval = `whether "${OBVIOUS}" replaces a required owner approval`;
      if (askYes && !baseAt) uncompared.push(approval);
      else if ((then === null || problem) && created >= YES_SINCE && !baseAt && paths?.length !== 0) unverified.push(approval);
    } else console.log(`ok   each line "${OBVIOUS}" links a comment and takes no yes of the floor's`);
    if (problem) console.log(opener("warning") + logged(ownMend`Not verified because the location of the copy at the base is uncertain. ${problem}. Check ${[...unverified, ...uncompared].join(", ") || "which checks applied at opening"}. Mend: check out the merge commit with its first parent and run the check again. If still uncertain, verify the path and rules at opening in the project or the library that carries them`));
    else {
      if (uncompared.length) console.log(opener("warning") + logged(ownMend`Not verified because the description check could not compare the change with its base: ${uncompared.join(", ")}. Mend: check out the merge commit with its first parent, verify the base's shape config and test paths and run the check again. Review any remaining gaps against the diff`));
      if (unverified.length) console.log(opener("warning") + logged(ownMend`Not verified because the description check could not read the base copy as it stood when the pull request opened: ${unverified.join(", ")}. Mend: verify on GitHub where the copy stood at opening, including any library that carried it, and review the description against its rules`));
    }
  // (a time, base or repository out of the form the host gives it is said, never skipped in silence: #1855)
  } else {
    const said = outOfForm(created, base, repo, WAITS_SINCE);
    if (said?.mend) fail(null, said.mend);
    else if (said && created) console.log(opener("warning") + logged(ownMend`Not verified beyond the headings. ${said.note}. Mend: supply BASE_SHA as a full commit hash and GITHUB_REPOSITORY as owner/repository, then run the check again`));
    else if (said) console.log(`ok   ${said.note}`);
  }
  for (const mend of mends) console.log(asText(`FAIL ${mend}`));
  process.exitCode = absent.length || mends.length ? 1 : 0;
  if (process.exitCode && keys.length === mends.length) {
    const copy = corePath();
    for (const part of absent) {
      if (!copy && part === HOLDS) keys.push(holds);
      else if (!copy && part === "What it asks of a project") keys.push("AGENTS.md: A pull request says what it asks of a project");
      else keys.push("tasks/reviews.md: Each PR has the headings");
    }
    reportRules(keys.filter(Boolean));
  }
}
