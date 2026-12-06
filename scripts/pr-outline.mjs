// What the description check asks of a queue planned from an outline (tasks/planning.md, "From an outline to a queue,
// one procedure"; #325; #1867, point 1): of a pull request that adds the first milestone's heading to the *progress
// file*, outline.mjs's reading, beside this file, so that the form the session that plans and the design check read
// is held on the runners too. Such a pull request is one whose head's progress file holds the heading of a milestone
// the *purpose page* at its head lists, where its base's held none of them: the page's path is read from the base's
// manifest, never the head's, and a project with no such page, or whose milestones the page does not list, is asked
// nothing, since its milestones were not planned from an outline. Its tasks are read as the check's other lines read
// an item, one it cannot read named and asked nothing, one GitHub's rate limit refused failed. It reads that the form
// is there, never that the page is true to the outline: that stays with the design check.
// pr-description.mjs, beside this file, says what the check asks as a whole, runs this one and exports what it holds.
import { MOST, takesIt } from "./done-when.mjs";
import { milestonesOf } from "./milestones.mjs";
import { outlineMends, PAGE_MOST, pageFaults, pageHeads, pageOf } from "./outline.mjs";
import { whole } from "./reading.mjs";
import { gitSync } from "./git-entry.mjs";
import { guardProcess } from "./revision.mjs";

guardProcess();

// Whether a pull request adds the first milestone's heading: `page` the purpose page at its head (null where it is
// not there), `before` and `after` the progress file at its base and its head.
export function addsFirst({ page, before, after }) {
  return page !== null && pageHeads(page, before).length === 0 && pageHeads(page, after).length > 0;
}

// Whether the progress file at the head (`after`) holds a milestone heading its base (`before`) did not, whatever page
// lists it: the reading where the page is too big to read.
export function addsHeading({ before, after }) {
  const key = (h) => h.item ?? h.words,
    had = new Set(milestonesOf(before).map(key));
  return milestonesOf(after).some((h) => !had.has(key(h)));
}

// The purpose page's text at the head of the checkout at `dir`, the merge commit, or null where it is not there.
export const pageAtHead = (dir, file) =>
  whole(gitSync(["show", `HEAD:${file}`], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 24 }));

// What the description check does of a queue planned from an outline (pr-description.mjs runs it): `asked`, its day
// come and the base's copy holding it, else `why` it is not; `queue`, the base as done-when.mjs's queueAt reads it,
// null where it could not be read; `read(item)` an item as done-when.mjs's readItem gives it, `already` the items the
// run's other lines read through it, with which it reads MOST at most (the rest named and asked nothing); `pageAt(file)`
// the page at the head, by default as pageAtHead reads it in the checkout at `dir`, refused unread past PAGE_MOST
// bytes, which fails only a pull request that adds a milestone heading (addsHeading). Gives { line } where nothing is asked, else outline.mjs's { mends, notes }.
export function outlineCheck({
  asked,
  why,
  queue,
  at = "",
  read,
  already = new Set(),
  dir = ".",
  pageAt = (file) => pageAtHead(dir, file),
}) {
  const not = "the form of a queue planned from an outline is not asked here: ";
  if (!asked) return { line: `${not}${why}` };
  if (!queue) return { line: `${not}the change could not be read against its base` };
  if (!takesIt(queue.manifest, at, "planning.md"))
    return { line: `${not}the manifest leaves planning.md out` };
  const file = pageOf(queue.manifest);
  if (file === null)
    return {
      line: `${not}the base's manifest names no plain path inside the project as its *purpose page*`,
    };
  const page = pageAt(file);
  if (page === null) return { line: `${not}no purpose page stands at ${file}` };
  // a page past PAGE_MOST is not read to tell which milestones it lists, so only a pull request that adds a milestone
  // heading of any kind is failed for it; what stood before asks nothing ("Nothing locks a project")
  if (Buffer.byteLength(page) > PAGE_MOST)
    return addsHeading(queue)
      ? { mends: pageFaults(page, file, at), notes: [] }
      : {
          line: `${not}the purpose page ${file} is past ${PAGE_MOST} bytes, so it is not read, and this pull request adds no milestone heading`,
        };
  if (!addsFirst({ page, before: queue.before, after: queue.after }))
    return { line: `${not}it adds no first heading of a milestone the purpose page ${file} lists` };
  return outlineMends({ page, file, queue: queue.after, read, at, most: MOST, already });
}
