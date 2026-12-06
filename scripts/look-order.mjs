// The scheduled look's reading of the pull requests that would merge out of order (look.mjs, which calls orderFinding;
// #553, point 1; #1180): a pull request that is ready (or merging, which only a ready one can be), whose line in the
// *progress file* merges "after #n", while an open pull request of that line ahead changes a file it changes too
// (tasks/planning.md, "One at a time orders the merges, not the building"; roles/shared/work-flow.md, "Lanes beside
// the main lane"). Two open pull requests that change one file are expected; only such a pair is listed. Beside them,
// a pull request off the default branch: an open one of this repository's own branches that merges into a branch
// other than the default one (roles/shared/work-flow.md, "The next task" and "Work from `main`"). Read exactly:
// the lines as queue.mjs reads them, the pull requests of this repository's own branches as look-pulls.mjs gives them,
// each joined to its line by the issues its description names as its own (owner-yes.mjs's issuesOf), and the files
// each changes as GitHub lists them, and the branch each merges into beside the default one, as the pull request gives
// both. What the host returns is data (SECURITY.md, rule 5): a number is read only as a
// whole number and a file's name is quoted, made plain, and never read, run or followed. It reads and writes nothing
// else, and fails nothing: what it cannot read leaves its issue as it stands, said.

import { ghApi, pagesOf } from "./labels.mjs";
import { issuesOf } from "./owner-yes.mjs";
import { progressRead } from "./look-pulls.mjs";
import { linesOf } from "./queue.mjs";
import { plain, TITLES } from "./look-kinds.mjs";

// The most files GitHub lists for one pull request; a list that long may be cut, so it is not read as whole.
export const FILES_MOST = 3000;
// The most shared files a pair's line names; the rest are counted.
const NAMED = 5;

const whole = (n) => Number.isSafeInteger(n) && n > 0;

// Each pair that would merge out of order: { later, lines, after, ahead, files }, `later` the ready pull request's
// number, `lines` the first issue of each line it belongs to, `after` the "after #n" of those lines that names the line
// ahead, `ahead` the open pull request of that line, `files` the files both change. `lines` are linesOf's; `pulls`
// { number, draft, body, own }; `filesOf(number)` the files a pull request changes, which throws where it cannot tell.
export function outOfOrder({ lines, pulls, filesOf }) {
  const own = pulls
    .filter((p) => p.own && whole(p.number))
    .map((p) => ({ ...p, issues: issuesOf(p.body) }));
  const pairs = [];
  for (const later of own.filter((p) => p.draft === false)) {
    const mine = lines.filter((l) => l.issues.some((n) => later.issues.includes(n)));
    for (const n of [...new Set(mine.flatMap((l) => l.after))]) {
      // (the line ahead: the line that names #n first, or #n alone where none does; #n may also name its pull request)
      const ahead = lines.find((l) => l.issues.includes(n))?.issues ?? [n];
      for (const other of own.filter(
        (p) =>
          p.number !== later.number && (p.number === n || p.issues.some((i) => ahead.includes(i))),
      )) {
        const theirs = new Set(filesOf(other.number)),
          files = filesOf(later.number).filter((f) => theirs.has(f));
        if (
          files.length &&
          !pairs.some((p) => p.later === later.number && p.ahead === other.number)
        )
          pairs.push({
            later: later.number,
            lines: mine.map((l) => l.issues[0]),
            after: n,
            ahead: other.number,
            files,
          });
      }
    }
  }
  return pairs;
}

// Each pull request off the default branch: { number, base }, an open one of this repository's own branches whose
// base, a branch's name, is not the default branch; one whose base or default branch the host gives as no name is not
// read.
export function offDefault(pulls) {
  const named = (b) => typeof b === "string" && b !== "";
  return pulls
    .filter(
      (p) => p.own && whole(p.number) && named(p.base) && named(p.trunk) && p.base !== p.trunk,
    )
    .map((p) => ({ number: p.number, base: p.base }));
}

// A file's name as the issue quotes it: a code span of plain text, never markup.
const quoted = (name) => `\`${plain(name).replace(/`/g, "'")}\``;

// The issue's body, given the pairs, the progress file's path and the pull requests off the default branch; null,
// which closes it, where there are neither.
export function orderBody(pairs, file, lanes = []) {
  if (!pairs.length && !lanes.length) return null;
  return [
    ...(pairs.length
      ? [
          `Ready pull requests that would merge out of order (\`core/scripts/look.mjs\`; the core's tasks/planning.md, "One at a time orders the merges, not the building"): each one's line in the *progress file* (\`${plain(file)}\`) merges after a line whose pull request is still open, and the two change a file in common. Each is a task an agent takes alone: the later one's auto-merge goes off, or it goes back to draft, until the one ahead has merged; then it brings its branch up to date and answers its checks and reviews on the result.`,
          "",
          ...pairs.map(
            (p) =>
              `- #${p.later} (the line of ${p.lines.map((n) => `#${n}`).join(", ")}, after #${p.after}) and #${p.ahead}, still open: both change ${p.files.slice(0, NAMED).map(quoted).join(", ")}${p.files.length > NAMED ? ` and ${p.files.length - NAMED} more` : ""}.`,
          ),
        ]
      : []),
    ...(pairs.length && lanes.length ? [""] : []),
    ...(lanes.length
      ? [
          `Pull requests that merge into a branch other than the default one (\`core/scripts/look.mjs\`; the core's roles/shared/work-flow.md, "The next task" and "Work from \`main\`"): every task's pull request merges into the default branch, and none is stacked on another's. Each is a task an agent takes alone: its base is changed to the default branch, a draft's too.`,
          "",
          ...lanes.map((l) => `- #${l.number}, into ${quoted(l.base)}.`),
        ]
      : []),
  ].join("\n");
}

// The files pull request `n` of `repo` changes, through `gh` (ghApi's form): every name GitHub lists, or a throw where a
// row is not in its form or the list may be cut.
export function filesOf(repo, n, gh = ghApi) {
  const rows = pagesOf(`repos/${repo}/pulls/${n}/files`, gh);
  if (rows.length >= FILES_MOST)
    throw new Error(`GitHub lists ${FILES_MOST} files or more for #${n}, a list it may have cut`);
  return rows.map((r) => {
    if (typeof r?.filename !== "string" || !r.filename)
      throw new Error(`a file of #${n} is not in GitHub's form`);
    return r.filename;
  });
}

// The finding, through `add`: the pairs, or why they could not be read. `pulls` as look-pulls.mjs's idleFinding gives
// them, or null where they could not be read; `read` the text of the progress file placed; `gh` ghApi's form.
export function orderFinding({ repo, manifest, pulls, gh = ghApi, read }, add) {
  if (!pulls) return add(TITLES.order, null, "the open pull requests could not be read");
  try {
    const queue = progressRead(manifest, read);
    if (queue.unread) return add(TITLES.order, null, queue.unread);
    const seen = new Map(),
      files = (n) => (seen.has(n) ? seen.get(n) : seen.set(n, filesOf(repo, n, gh)).get(n));
    add(
      TITLES.order,
      orderBody(
        outOfOrder({ lines: linesOf(queue.text), pulls, filesOf: files }),
        queue.file,
        offDefault(pulls),
      ),
    );
  } catch {
    add(
      TITLES.order,
      null,
      "the progress file or the files a pull request changes could not be read",
    );
  }
}
