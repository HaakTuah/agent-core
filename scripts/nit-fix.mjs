#!/usr/bin/env node
// Does a revision change only the lines its findings pointed to (tasks/reviews.md, "A fix of a nit gets no new review";
// #2048, point 3)? Run by the builder, in its clone, before it posts the note that a revision fixing what findings that
// do not block named needs no review. Given the commit the findings were made on, by its whole SHA, and each place they
// named (`path:line` or `path:first-last`), it lists every file changed from that commit to HEAD (`git diff --raw`,
// whole and from the root, whatever git's settings hide: a submodule, a folder's view), reads each one's `git diff -U0`
// of its two blobs by their SHAs, no path read as a pattern, and passes only where HEAD stands on it through commits of
// one parent each, every file changed is a file of text or one that runs, already there and still there, its mode
// kept, and each hunk's old lines lie within one place named in its file, widened by SLACK lines on each side, those
// that meet or overlap joined into one, the hunks within one such place adding, all together, no more lines than it
// holds (within). It prints the line the note carries, "Nit fix proved:
// <HEAD> on <the commit>", which the code-review status reads (code-review-wait.mjs, nitFixes) to let the reviews of
// that commit stand across the revision; otherwise each failure with its mend. What it does not prove: that the places
// are those the findings named, or that the findings were non-blocking, which the note's reader and the reviews that
// come next hold; the status asks the reviews of the commit to have found nothing blocking. It reads; it writes nothing.
// Git and Node's own modules.
//
// Usage:  node scripts/nit-fix.mjs <the commit the findings were made on, its whole SHA> <place>...
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

/** The lines on each side of a place a fix may touch too (a comment above it, a brace below). */
export const SLACK = 3;
export { PROVED } from "./review-comments.mjs";
const SHA = /^[0-9a-f]{40}$/u;
/** The modes of a file of text or one that runs; a link (120000) or a submodule (160000) holds no line a fix keeps to. */
const FILE_MODES = ["100644", "100755"];

// A place a finding named: { file, first, last }, or null where it is not `path:line` or `path:first-last`, the path
// relative, with no empty or `..` part and no backslash, the lines whole numbers from 1, the first no later than the last
export function placeOf(text) {
  const m = /^([^\s:\\][^:\\]*):([1-9]\d{0,6})(?:-([1-9]\d{0,6}))?$/u.exec(String(text));
  if (!m || m[1].split("/").some((part) => part === ".." || part === "")) return null;
  const first = Number(m[2]),
    last = Number(m[3] ?? m[2]);
  return first <= last ? { file: m[1], first, last } : null;
}

// The hunks of one file's `git diff -U0`: { hunks: [{ start, removed, added }] } on the old side, or { why } where it is
// more than lines changed in place (a file added or taken out, a mode changed, a binary file) or none is read
export function hunksOf(diff) {
  if (
    /^(?:new file mode|deleted file mode|old mode|new mode|Binary files |GIT binary patch)/mu.test(
      diff,
    )
  )
    return { why: "it adds or takes out a file, changes a mode or a binary file" };
  const hunks = [];
  for (const m of diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+\d+(?:,(\d+))? @@/gmu))
    hunks.push({ start: Number(m[1]), removed: Number(m[2] ?? 1), added: Number(m[3] ?? 1) });
  return hunks.length === 0 ? { why: "git read no line changed in it" } : { hunks };
}

// The entries of `git diff --raw -z --no-abbrev`: [{ file, before, after, from, to, status }], the modes and blobs'
// SHAs on each side; a record of no such form is read as a status no fix has ("?"), so it fails
export function rawOf(text) {
  const parts = String(text).split("\0"),
    out = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const m = /^:(\d{6}) (\d{6}) ([0-9a-f]{40,64}) ([0-9a-f]{40,64}) ([A-Z])\d*$/u.exec(parts[i]);
    out.push(
      m
        ? { file: parts[i + 1], before: m[1], after: m[2], from: m[3], to: m[4], status: m[5] }
        : { file: parts[i + 1] || parts[i], status: "?" },
    );
  }
  return out;
}

// Whether every hunk of a file lies within the places named in it, each widened by SLACK and those that meet or
// overlap joined into one, so a place named twice gives no more room: its old lines (or, where it only adds, the line
// it adds after and the next) inside one, and no more lines added, by all the hunks it takes together, than it holds
// (git gives insertions after neighbouring lines as hunks of their own)
export function within(hunks, places) {
  const spans = [];
  for (const { first, last } of [...places].sort((a, b) => a.first - b.first)) {
    const lo = first - SLACK,
      hi = last + SLACK,
      prev = spans.at(-1);
    if (prev && lo <= prev.hi + 1) prev.hi = Math.max(prev.hi, hi);
    else spans.push({ lo, hi });
  }
  const room = spans.map(({ lo, hi }) => hi - lo + 1);
  return hunks.every(({ start, removed, added }) => {
    const end = removed === 0 ? start + 1 : start + removed - 1;
    const at = spans.findIndex(({ lo, hi }) => start >= lo && end <= hi);
    if (at < 0 || added > room[at]) return false;
    room[at] -= added;
    return true;
  });
}

// The verdict on a revision: { ok: true, line } or { ok: false, why }; `git` runs git in the clone and returns its
// output, throwing where git fails
export function prove(base, texts, git) {
  if (!SHA.test(String(base)))
    return {
      ok: false,
      why: own`the commit the findings were made on is no whole SHA. Mend: give its forty characters, as the review names it`,
    };
  if (texts.length === 0)
    return {
      ok: false,
      why: own`no place named. Mend: give each place the findings named, as path:line or path:first-last`,
    };
  const places = texts.map((text) => ({ text, place: placeOf(text) }));
  const bad = places.find(({ place }) => place === null);
  if (bad)
    return {
      ok: false,
      why: own`${bad.text} is no place a finding names. Mend: give each as path:line or path:first-last, the path from the repository's root`,
    };
  let head;
  try {
    head = git(["rev-parse", "--verify", "-q", "HEAD^{commit}"]).trim();
    git(["merge-base", "--is-ancestor", base, head]);
  } catch {
    return {
      ok: false,
      why: own`HEAD does not stand on ${base.slice(0, 7)}. Mend: fetch that commit, or ask the revision's review, since its fix is no nit's alone`,
    };
  }
  if (head === base)
    return {
      ok: false,
      why: own`HEAD is the commit the findings were made on. Mend: commit the fix first`,
    };
  if (git(["rev-list", "--min-parents=2", `${base}..${head}`]).trim() !== "")
    return {
      ok: false,
      why: own`a merge stands between ${base.slice(0, 7)} and HEAD. Mend: prove the fix before bringing the branch up to date, or ask the revision's review`,
    };
  const changed = rawOf(
    git([
      "diff",
      "--raw",
      "-z",
      "--no-abbrev",
      "--no-renames",
      "--no-relative",
      "--ignore-submodules=none",
      "--no-ext-diff",
      base,
      head,
    ]),
  );
  if (changed.length === 0)
    return {
      ok: false,
      why: own`nothing changed since ${base.slice(0, 7)}. Mend: commit the fix first`,
    };
  for (const { file, before, after, from, to, status } of changed) {
    if (status !== "M" || before !== after || !FILE_MODES.includes(before))
      return {
        ok: false,
        why: own`${file}: it adds or takes out a file, changes a mode or is no file of text, more than a nit's fix. Mend: ask the revision's review`,
      };
    const read = hunksOf(
      git(["diff", "-U0", "--no-ext-diff", "--no-color", "--no-textconv", from, to]),
    );
    if (read.why)
      return {
        ok: false,
        why: own`${file}: ${read.why}, more than a nit's fix. Mend: ask the revision's review`,
      };
    const named = places.filter(({ place }) => place.file === file).map(({ place }) => place);
    if (!within(read.hunks, named))
      return {
        ok: false,
        why: own`${file} changes lines beyond the places named. Mend: undo what lies beyond them (each place widened by ${SLACK} lines), or ask the revision's review`,
      };
  }
  return {
    ok: true,
    line: `Nit fix proved: ${head} on ${base}, each change within ${texts.join(", ")}.`,
  };
}

if (guard(import.meta.url)) {
  const [base, ...texts] = process.argv.slice(2);
  if (!base) {
    console.error(
      "usage: node scripts/nit-fix.mjs <the commit the findings were made on, its whole SHA> <path:line or path:first-last>...",
    );
    process.exit(2);
  }
  const verdict = prove(base, texts, (args) =>
    gitExec(args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 64 * 1024 * 1024,
    }),
  );
  if (!verdict.ok) {
    console.error(`FAIL ${verdict.why}`);
    process.exit(1);
  }
  console.log(verdict.line);
}
