// The form of a queue planned from an outline (tasks/planning.md, "From an outline to a queue, one procedure"; #325):
// the *purpose page* stands, with text under each of its headings, PARTS; each milestone it lists under "Milestones"
// names its issue and says a line of its own; the *progress file* holds one milestone's heading, the first cut into
// tasks, which the page lists and which is in the form milestones.mjs reads; and each task under it is an issue whose
// current text holds its "Done when" lines in the form done-when.mjs reads. It reads the form, not that the page is
// true to the outline or the milestones well cut: that stays with the design check. The session that plans runs it
// before its pull request is marked ready, and the design check runs it again; nothing runs it by itself. Each task is
// read through gh as done-when.mjs reads an item, at most READ of them; one it cannot read is asked nothing, and it
// says so. It reads only and posts nothing. gh, git and Node's own modules; its own test, outline-test.mjs.
//
//   node core/scripts/outline.mjs     from a project's root (in the core: node scripts/outline.mjs): each failure
//                                     with its mend, exit 1 where one stands
import { entryFaults, entryOf, headingOf, ITEM, ownerAt, progressOf, readItem, section } from "./done-when.mjs";
import { formFaults, isPart, milestonesOf } from "./milestones.mjs";
import { coreItself, corePath, manifestRead } from "./core-path.mjs";
import { repoOf } from "./core-cost.mjs";
import { ownText } from "./own-read.mjs";
import { guard } from "./mend.mjs";

export const PAGE = "docs/purpose.md";
export const PARTS = ["Who uses it", "What it does", "What it is not", "What is not known", "Milestones"];
// The most tasks of the first milestone one run reads, each with a call or a few.
export const READ = 50;
const lines = text => String(text ?? "").split(/\r\n|\r|\n/u);

// The path a project's rules name for its *purpose page* (the manifest's row, or a line of the core's AGENTS.md that
// gives the slot), else PAGE; null where the name is no plain path inside the project.
export function pageOf(rules) {
  const named = /\*purpose page\*\s*(?:\|\s*|:\s*)`([^`\n]+)`/u.exec(String(rules ?? ""))?.[1] ?? PAGE;
  return /^[\w][\w.-]*(\/[\w][\w.-]*)*$/u.test(named) ? named : null;
}

// The text under the page's first heading that is `part` (as the description check reads a part: isPart), up to the
// next heading; null where there is no such heading.
function partOf(text, part) {
  const all = lines(text), at = all.findIndex(l => { const h = headingOf(l); return h !== null && isPart(h, part); });
  if (at < 0) return null;
  const out = [];
  for (const l of all.slice(at + 1)) { if (headingOf(l) !== null) break; out.push(l); }
  return out.join("\n");
}

// The milestones the page lists under "Milestones", in order: [{ item, said }], `item` the first issue an entry names or
// null, `said` whether it says more than its issue.
export function listed(text) {
  return (section(text, "Milestones") ?? []).map(entry => {
    const item = entry.match(ITEM)?.[0] ?? null;
    return { item, said: /\p{L}/u.test(item ? entry.replace(item, "") : entry) };
  });
}

// The faults of the page's form, each a line with its mend; `file` its path, `at` where the core lies ("core/").
export function pageFaults(text, file, at = "") {
  const where = `(${at}tasks/planning.md, "From an outline to a queue, one procedure")`;
  if (text === null) return [`the purpose page ${file} is not there. Mend: write it from the outline, under the headings ${PARTS.map(p => `"${p}"`).join(", ")}, or name the page the project keeps in the manifest's row *purpose page* ${where}`];
  const out = [];
  for (const part of PARTS) {
    const under = partOf(text, part);
    if (under === null) out.push(`the purpose page ${file} has no heading "${part}". Mend: add it, with what the outline gives for it ${where}`);
    else if (!/\S/u.test(under)) out.push(`the purpose page ${file} has nothing under "${part}". Mend: write under it what the outline gives for it, or what is taken as a reading, said so ${where}`);
  }
  const ms = listed(text);
  if (partOf(text, "Milestones") !== null && !ms.length) out.push(`the purpose page ${file} lists no milestone under "Milestones". Mend: list each, in order, as an item naming its issue, the thinnest whole first, each later one in a line or two ${where}`);
  ms.forEach((m, i) => {
    if (!m.item) out.push(`milestone ${i + 1} on the purpose page ${file} names no issue. Mend: file the milestone's issue, saying the state the owner can use and try there and what is judged there, and name it ("#<n>") ${where}`);
    else if (!m.said) out.push(`milestone ${m.item} on the purpose page ${file} says nothing beside its issue. Mend: say in a line or two what the owner can use and try there ${where}`);
  });
  return out;
}

// Every failure for a queue planned from an outline: `page` the purpose page's text (null where it is not there),
// `file` its path, `queue` the progress file's text, `read(item)` an item as done-when.mjs's readItem gives it ({ body }
// its current text, { limited: true } where the rate limit refused it, or null where it cannot be read). Returns
// { mends, notes }, each failure a line with its mend.
export function outlineMends({ page, file = PAGE, queue, read, at = "" }) {
  const where = `(${at}tasks/planning.md, "From an outline to a queue, one procedure")`;
  const mends = pageFaults(page, file, at), notes = [];
  mends.push(...formFaults(queue).map(f => `${f.what} ${where}`));
  const heads = milestonesOf(queue);
  if (!heads.length) return { mends: [...mends, `the progress file holds no milestone's heading. Mend: cut the first milestone into tasks, each an issue with its "Done when" lines, under a heading "Milestone #<its issue>: <what the owner can use and try there>" ${where}`], notes };
  if (heads.length > 1) mends.push(`the progress file holds ${heads.length} milestones' headings, where only the first is cut into tasks. Mend: take out the later headings and their lines; each joins once the milestone before it is reached, cut from the outline as it then stands ${where}`);
  const onPage = new Set(page === null ? [] : listed(page).map(m => m.item).filter(Boolean));
  for (const h of heads) if (h.item && page !== null && !onPage.has(h.item)) mends.push(`the milestone ${h.item} of the progress file is not listed on the purpose page ${file}. Mend: list it under "Milestones" in its place in the order, or name there the milestone the page lists ${where}`);
  const tasks = [...new Set(heads[0].lines)];
  if (tasks.length > READ) notes.push(`the first milestone has ${tasks.length} tasks; the first ${READ} were read, and the rest asked nothing`);
  for (const item of tasks.slice(0, READ)) {
    const got = read(item);
    if (got?.limited) { mends.push(`${item} could not be read: GitHub's rate limit was reached. Mend: run this again once the hour turns ${where}`); continue; }
    if (!got) { notes.push(`${item} could not be read, so nothing is asked of it`); continue; }
    const e = entryOf(got.body);
    if (!e) mends.push(`${item}, a task of the first milestone, has no "Done when" in its current text. Mend: add the heading "Done when" with its lines, as ${at}tasks/done-when.md asks ${where}`);
    else mends.push(...entryFaults(e, item, at));
  }
  return { mends, notes };
}

// The run from the project's root (the process's directory): its lines and its exit code. `repo` the repository its
// tasks are read from (none: no issue is read, and it says so).
export function run({ repo = repoOf() } = {}) {
  const own = coreItself();
  const { text: manifest, unread } = own ? { text: ownText("AGENTS.md"), unread: null } : manifestRead("core-manifest.md");
  const at = own ? "" : corePath(".");
  const file = pageOf(manifest), progress = progressOf(manifest);
  if (unread) return { lines: [`FAIL: ${unread}`], code: 1 };
  if (file === null) return { lines: [`FAIL: the manifest's *purpose page* is no plain path inside the project. Mend: name one, as \`docs/purpose.md\`, or leave the row out for ${PAGE} (${at}tasks/planning.md)`], code: 1 };
  const owner = ownerAt(manifest, at, repo ?? "");
  const read = item => (repo || item.startsWith("inbox/") ? readItem(repo ?? "", item, ".", owner) : null);
  const { mends, notes } = outlineMends({ page: ownText(file), file, queue: ownText(progress) ?? "", read, at });
  const lines = [...notes.map(n => `note ${n}`), ...(repo ? [] : ["note the repository could not be named (no GITHUB_REPOSITORY, no GitHub origin), so no issue was read"]),
    ...mends.map(m => `FAIL ${m}`)];
  if (!mends.length) lines.push(`ok   the purpose page ${file}, the first milestone and its tasks are in their form`);
  return { lines, code: mends.length ? 1 : 0 };
}

if (guard(import.meta.url)) {
  const { lines: out, code } = run();
  console.log(out.join("\n"));
  process.exitCode = code;
}
