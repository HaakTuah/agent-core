// The form of a queue planned from an outline (tasks/planning.md, "From an outline to a queue, one procedure"; #325):
// the *purpose page* stands, with text under each of its headings, PARTS; each milestone it lists under "Milestones"
// names its issue and says a line of its own; the *progress file* holds the heading of one milestone the page lists,
// the first cut into tasks, in the form milestones.mjs reads (the project's own milestones, which the page does not
// list, are not its to read); and each task under it is an issue whose current text holds its "Done when" lines in the
// form done-when.mjs reads. It reads the form, not that the page is true to the outline or the milestones well cut:
// that stays with the design check. The session that plans runs it before its pull request is marked ready, the
// design check runs it again, and the description check runs its reading on the runners, of the pull request that adds
// the first milestone's heading (pr-outline.mjs, beside this file). Each task is read through gh as done-when.mjs reads an item,
// at most READ of them (the description check, MOST with the items its other lines read); one it cannot read is asked nothing, and it says so. It reads only and posts nothing. gh, git
// and Node's own modules; its own test, outline-test.mjs.
//
//   node core/scripts/outline.mjs     from a project's root (in the core: node scripts/outline.mjs): each failure
//                                     with its mend, exit 1 where one stands
//   --page <path>                     the page of a feature planned from an outline, beside the project's own page
import {
  entryFaults,
  entryOf,
  headingOf,
  ITEM,
  ownerAt,
  progressOf,
  readItem,
  section,
} from "./done-when.mjs";
import { formFaults, milestonesOf, under } from "./milestones.mjs";
import { coreItself, corePath, manifestRead } from "./core-path.mjs";
import { repoOf } from "./core-cost.mjs";
import { ownText } from "./own-read.mjs";
import { andHidden } from "./hidden.mjs";
import { plainPath } from "./choices-records.mjs";
import { own } from "./own-mend.mjs";
import { guard } from "./mend.mjs";

export const PAGE = "docs/purpose.md";
export const PARTS = [
  "Who uses it",
  "What it does",
  "What it is not",
  "What is not known",
  "Milestones",
];
// The most tasks of the first milestone one run reads, each with a call or a few.
export const READ = 50;
// The most bytes of a purpose page read: past them it is refused unread, a failure with its mend.
export const PAGE_MOST = 1 << 20;
// the page's faults a run prints, the rest counted in one line (SECURITY.md, 5)
export const SHOWN = 12;
const tooBig = (text) => text !== null && Buffer.byteLength(text) > PAGE_MOST;
const lines = (text) => String(text ?? "").split(/\r\n|\r|\n/u);

// The path a project's rules name for its *purpose page* (the manifest's row, or a line of the core's AGENTS.md that
// gives the slot), else PAGE; null where the name is no plain path inside the project.
export function pageOf(rules) {
  const named =
    /\*purpose page\*\s*(?:\|\s*|:\s*)`([^`\n]+)`/u.exec(String(rules ?? ""))?.[1] ?? PAGE;
  return plainPath(named) ? named : null;
}

// A heading's words as a part is matched: marks before and after set aside, blanks as one, any case. (The marks after
// are taken off from the end, a character at a time, so that the time grows with the heading's length alone.)
const WORD = /[\p{L}\p{N}]/u;
function plainWords(text) {
  const chars = [...String(text).replace(/^[^\p{L}\p{N}]+/u, "")];
  let end = chars.length;
  while (end > 0 && !WORD.test(chars[end - 1])) end--;
  return chars.slice(0, end).join("").replace(/\s+/gu, " ").toLowerCase();
}

// The text under the page's first Markdown heading whose words are `part`'s whole, its subheadings among it, up to the
// next heading of its level or above, as milestones.mjs's `under` reads it from that heading on; null where none.
function partOf(text, part) {
  const all = lines(text),
    at = all.findIndex(
      (l) => /^ {0,3}#/u.test(l) && plainWords(headingOf(l) ?? "") === plainWords(part),
    );
  return at < 0 ? null : under(all.slice(at).join("\n"), part);
}

// The milestones the page lists under "Milestones", in order: [{ item, said }], `item` the first issue an entry names or
// null, `said` whether it says more than its issue and the word "Milestone".
export function listed(text) {
  const part = partOf(text, "Milestones");
  // the part's items as done-when.mjs's `section` reads a heading's (those under a subheading of it are not read)
  return (part === null ? [] : section(`## Milestones\n${part}`, "Milestones")).map((entry) => {
    const item = entry.match(ITEM)?.[0] ?? null;
    return {
      item,
      said: /\p{L}/u.test(
        (item ? entry.replace(item, "") : entry).replace(/\bmilestones?\b/giu, ""),
      ),
    };
  });
}

// The faults of the page's form, each a line with its mend; `file` its path, `at` where the core lies ("core/").
export function pageFaults(text, file, at = "") {
  const where = `(${at}tasks/planning.md, "From an outline to a queue, one procedure")`;
  if (text === null)
    return [
      own`the purpose page ${file} is not there. Mend: write it from the outline, under the headings ${PARTS.map((p) => `"${p}"`).join(", ")}, or name the page the project keeps in the manifest's row *purpose page* ${where}`,
    ];
  if (tooBig(text))
    return [
      own`the purpose page ${file} is past ${PAGE_MOST} bytes, so it is not read. Mend: keep it to the parts and milestones the outline gives, well under that ${where}`,
    ];
  const out = [];
  for (const part of PARTS) {
    const under = partOf(text, part);
    if (under === null)
      out.push(
        own`the purpose page ${file} has no heading "${part}". Mend: add it, with what the outline gives for it ${where}`,
      );
    else if (!/\S/u.test(under))
      out.push(
        own`the purpose page ${file} has nothing under "${part}". Mend: write under it what the outline gives for it, or what is taken as a reading, said so ${where}`,
      );
  }
  const ms = listed(text);
  if (partOf(text, "Milestones") !== null && !ms.length)
    out.push(
      own`the purpose page ${file} lists no milestone under "Milestones". Mend: list each, in order, as an item naming its issue, the thinnest whole first, each later one in a line or two ${where}`,
    );
  // past SHOWN a fault is only counted, never built
  let more = 0;
  ms.forEach((m, i) => {
    if (m.item && m.said) return;
    if (out.length >= SHOWN) more++;
    else if (!m.item)
      out.push(
        own`milestone ${i + 1} on the purpose page ${file} names no issue. Mend: file the milestone's issue, saying the state the owner can use and try there and what is judged there, and name it ("#<n>") ${where}`,
      );
    else
      out.push(
        own`milestone ${m.item} on the purpose page ${file} says nothing beside its issue. Mend: say in a line or two what the owner can use and try there ${where}`,
      );
  });
  return more
    ? [
        ...out,
        own`the purpose page ${file} has ${more} more faults of the kinds above, not printed. Mend: mend those above and run this again ${where}`,
      ]
    : out;
}

// The most of a list a line names, the rest counted: "#1, #2 and 3 more".
const named = (list) =>
  list.length <= SHOWN
    ? list.join(", ")
    : `${list.slice(0, SHOWN).join(", ")} and ${list.length - SHOWN} more`;

// The headings of the progress file `queue` that name a milestone the purpose page `page` lists, as milestones.mjs's
// milestonesOf gives them ({ item, lines }); the one reading of which milestones were planned from the outline.
export function pageHeads(page, queue) {
  const onPage = new Set(
    listed(page)
      .map((m) => m.item)
      .filter(Boolean),
  );
  return milestonesOf(queue).filter((h) => onPage.has(h.item));
}

// Every failure for a queue planned from an outline: `page` the purpose page's text (null where it is not there),
// `file` its path, `queue` the progress file's text, `read(item)` an item as done-when.mjs's readItem gives it ({ body }
// its current text, { limited: true } where the rate limit refused it, or null where it cannot be read). Returns
// { mends, notes }, each failure a line with its mend. `most` the items one run reads, `already` those it read before,
// which `read` gives again at no cost: the description check's MOST and its items (pr-outline.mjs), the hand run's READ.
export function outlineMends({
  page,
  file = PAGE,
  queue,
  read,
  at = "",
  most = READ,
  already = new Set(),
}) {
  const where = `(${at}tasks/planning.md, "From an outline to a queue, one procedure")`;
  const mends = pageFaults(page, file, at),
    notes = [];
  if (page === null || tooBig(page)) return { mends, notes };
  const heads = pageHeads(page, queue);
  mends.push(
    ...formFaults(queue, where)
      .filter((f) => heads.some((h) => f.key === `empty ${h.item}`))
      .map((f) => f.what),
  );
  if (!heads.length)
    return {
      mends: [
        ...mends,
        own`the progress file holds no heading of a milestone the purpose page ${file} lists. Mend: cut the first milestone the page lists into tasks, each an issue with its "Done when" lines, under a heading "Milestone #<its issue>: <what the owner can use and try there>", whatever unit the *milestone* slot names ${where}`,
      ],
      notes,
    };
  if (heads.length > 1)
    mends.push(
      own`the progress file holds the headings of ${heads.length} milestones the purpose page ${file} lists (${heads.map((h) => h.item).join(", ")}), where only the first is cut into tasks. Mend: take out the later headings and their lines; each joins once the milestone before it is reached, cut from the outline as it then stands ${where}`,
    );
  const tasks = [...new Set(heads[0].lines)];
  let left = most - already.size;
  const reads = tasks.filter((i) => already.has(i) || left-- > 0);
  if (reads.length < tasks.length)
    notes.push(
      `the first milestone has ${tasks.length} tasks; ${reads.length} were read${already.size ? `, with the ${already.size} items this run read before, ${most} at most` : ""}, and ${named(tasks.filter((i) => !reads.includes(i)))} asked nothing`,
    );
  for (const item of reads) {
    const got = read(item);
    if (got?.limited) {
      mends.push(
        own`${item} could not be read: GitHub's rate limit was reached. Mend: run this again once the hour turns ${where}`,
      );
      continue;
    }
    if (!got) {
      notes.push(`${item} could not be read, so nothing is asked of it`);
      continue;
    }
    const e = entryOf(got.body);
    if (!e)
      mends.push(
        own`${item}, a task of the first milestone, has no "Done when" in its current text. Mend: add the heading "Done when" with its lines, as ${at}tasks/done-when.md asks ${where}`,
      );
    else mends.push(...entryFaults(e, item, at));
  }
  return { mends, notes };
}

// The page a run reads: `page` where given (--page), else the one the manifest names; { fail } where it is no plain
// path inside the project.
function pageFile(manifest, page, at) {
  if (page !== undefined)
    return plainPath(page)
      ? { file: page }
      : {
          fail: own`the page given with --page is no plain path inside the project. Mend: give one from the project's root, as \`docs/feature.md\` (${at}tasks/planning.md)`,
        };
  const file = pageOf(manifest);
  return file !== null
    ? { file }
    : {
        fail: own`the manifest's *purpose page* is no plain path inside the project. Mend: name one, as \`docs/purpose.md\`, or leave the row out for ${PAGE} (${at}tasks/planning.md)`,
      };
}

// The run from the project's root (the process's directory): its lines and its exit code. `repo` the repository its
// tasks are read from (none: no issue is read, and it says so); `page` a feature's page, read in place of the
// project's (--page).
export function run({ repo = repoOf(), page } = {}) {
  const itself = coreItself();
  const { text: manifest, unread } = itself
    ? { text: andHidden(".", "AGENTS.md", ownText("AGENTS.md"), ownText), unread: null }
    : manifestRead("core-manifest.md");
  const at = itself ? "" : corePath(".");
  const { file, fail } = pageFile(manifest, page, at),
    progress = progressOf(manifest);
  if (unread) return { lines: [`FAIL: ${unread}`], code: 1 };
  if (fail) return { lines: [`FAIL: ${fail}`], code: 1 };
  const owner = ownerAt(manifest, at, repo ?? "");
  const read = (item) =>
    repo || item.startsWith("inbox/") ? readItem(repo ?? "", item, ".", owner) : null;
  const { mends, notes } = outlineMends({
    page: ownText(file),
    file,
    queue: ownText(progress) ?? "",
    read,
    at,
  });
  const lines = [
    ...notes.map((n) => `note ${n}`),
    ...(repo
      ? []
      : [
          "note the repository could not be named (no GITHUB_REPOSITORY, no GitHub origin), so no issue was read",
        ]),
    ...mends.map((m) => `FAIL ${m}`),
  ];
  if (!mends.length)
    lines.push(
      `ok   the purpose page ${file}, the first milestone and its tasks are in their form`,
    );
  return { lines, code: mends.length ? 1 : 0 };
}

if (guard(import.meta.url)) {
  const at = process.argv.indexOf("--page");
  const { lines: out, code } = run(at < 0 ? {} : { page: process.argv[at + 1] ?? "" });
  console.log(out.join("\n"));
  process.exitCode = code;
}
