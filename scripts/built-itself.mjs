// The scheduled look's reader of "It builds nothing itself" (roles/orchestrator.md; #1118): a commit made over the
// last LOOK_HOURS, on any branch the checkout holds, whose message names a session that held the orchestrator's lease
// (lease.mjs) over that time or the term before it, and that changes a file other than the *progress file*, the one
// file the orchestrator writes. Such a commit is the orchestrator's own build. The look keeps one issue while one
// stands and closes it once none does. A session is named in a line of the form `<Tool>-Session: <id or link>`, whose
// value, or its link's last part, is the lease's session exactly. Held in part: a tool that writes no such line (of
// the core's tools only Claude Code's cloud sessions write one, `Claude-Session:`), a commit no branch here holds and a
// merge commit go unread. What it reads (floor rule 5): the lease's comments of the owner's account, through lease.mjs
// and its limits; git's list of commits, by their hashes and times, those whose message holds a lease's session, at
// most COMMITS of them a session over the look's reach, past which the reading is said unread; each such commit's
// message, up to MESSAGE characters, and its changed paths, NUL-separated; each git call stopped at 60 s. A commit
// dated past the look's own time, as a skewed clock or a forged date leaves it, is not read. It prints a commit's short
// hash, the session and a count, never a message or a path. Node's own modules, git and gh.
import { progressOf } from "./done-when.mjs";
import { aRepository, oneLine } from "./guards.mjs";
import { LOOK_HOURS, TERM_HOURS, chosenIssue, entriesOf, hostOf } from "./lease.mjs";
import { timeOf } from "./moment.mjs";
import { ownText } from "./own-read.mjs";
import { andHidden } from "./hidden.mjs";
import { guardProcess } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
guardProcess();

export const TITLE = "The orchestrator's session committed more than the queue";
export const COMMITS = 500;
const HOUR = 3600000,
  MESSAGE = 65536,
  MOST = 1 << 20,
  SKEW = 300000;
const LINE = /^[A-Za-z][A-Za-z-]{0,39}-Session:[ \t]*(\S{1,300})$/u,
  HASH = /^[0-9a-f]{40,64}$/u;

const iso = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/u, "Z");

// git in the folder `dir`: its output, or null where it failed, printed past its buffer or ran past its time.
export const gitIn =
  (dir) =>
  (...args) => {
    const r = gitSync(args, { cwd: dir, encoding: "utf8", maxBuffer: 1 << 24, timeout: 60000 });
    return r.status === 0 && !r.error ? r.stdout : null;
  };

// The sessions a commit's message names, each the value of a session line, or its link's last part.
export const sessionsOf = (message) =>
  String(message ?? "")
    .split(/\r?\n/u)
    .map((l) => LINE.exec(l.trim())?.[1])
    .filter(Boolean)
    .map((v) => v.split("/").filter(Boolean).at(-1));

// The progress file's path: the manifest's slot, or in the core, where no manifest stands, AGENTS.md's.
function progressHere(manifest, dir) {
  if (manifest !== null && manifest !== undefined) return progressOf(manifest);
  const read = (f) => ownText(`${dir}/${f}`, { root: dir, bound: MOST, linked: false });
  return progressOf(andHidden(dir, "AGENTS.md", read("AGENTS.md"), read) ?? "");
}

// The commits from `since` to `until` (times in milliseconds, `until` given a few minutes' slack for a clock's skew) that
// a session of `sessions` made and that change a file other than `progress`: each { sha, session, files }, files the
// count of those other files. Throws where git cannot read them, or where more than COMMITS name one session.
export function builtBy(git, sessions, since, until, progress) {
  const found = [];
  for (const session of sessions) {
    // (the time is read here, never by --since, whose walk stops at the first commits older than it)
    const listed = git(
      "log",
      "--all",
      "--no-merges",
      "--fixed-strings",
      `--grep=${session}`,
      "--format=%H %ct",
    );
    if (listed === null) throw new Error("git could not list the commits");
    const recent = new Set(
      listed
        .split("\n")
        .map((l) => l.split(" "))
        .filter(
          ([h, t]) =>
            HASH.test(h ?? "") && Number(t) * 1000 >= since && Number(t) * 1000 <= until + SKEW,
        )
        .map(([h]) => h),
    );
    if (recent.size > COMMITS)
      throw new Error(
        `more than ${COMMITS} commits name the session ${session}, past which none is read`,
      );
    for (const sha of recent) {
      const message = git("show", "-s", "--format=%B", sha);
      if (message === null || message.length > MESSAGE || !sessionsOf(message).includes(session))
        continue;
      const paths = git("diff-tree", "--no-commit-id", "--name-only", "-r", "-z", "--root", sha);
      if (paths === null) throw new Error(`git could not read the paths of ${sha.slice(0, 12)}`);
      const files = paths.split("\0").filter((p) => p && p !== progress).length;
      if (files) found.push({ sha, session, files });
    }
  }
  return found;
}

// The scheduled look's reader (look.mjs, DUE): its issue while such a commit stands, closed once none does; none at all
// where no lease issue stands, or no repository on the host is named.
export function dueIssue(
  { repo, owner, at, manifest },
  host = () => hostOf(repo),
  git = gitIn(process.cwd()),
  dir = process.cwd(),
) {
  if (!aRepository(repo ?? "")) return null;
  try {
    const now = timeOf(at) ?? Date.now();
    const h = host(),
      since = iso(now - (LOOK_HOURS + TERM_HOURS) * HOUR);
    const holds = (issue) =>
      entriesOf(h.comments(issue, since), owner).some((e) => e.kind === "lease");
    const issue = chosenIssue(h.issues(owner), holds);
    if (!issue) return null;
    const sessions = [
      ...new Set(
        entriesOf(h.comments(issue, since), owner)
          .filter((e) => e.kind === "lease")
          .map((e) => e.session),
      ),
    ];
    const progress = progressHere(manifest, dir);
    const found = builtBy(git, sessions, now - LOOK_HOURS * HOUR, now, progress);
    if (!found.length) return { title: TITLE, body: null };
    return {
      title: TITLE,
      owner: false,
      body: [
        `Over the last ${LOOK_HOURS} hours, a session that held the orchestrator's lease (#${issue.number}) committed more than the progress file (\`${progress}\`), where roles/orchestrator.md, "It builds nothing itself", gives every lane to a builder session of its own (\`core/scripts/built-itself.mjs\`, which the look runs):`,
        "",
        ...found.map(
          (f) =>
            `- ${f.sha.slice(0, 12)}, by ${f.session}: ${f.files} file${f.files === 1 ? "" : "s"} beyond it`,
        ),
        "",
        "A task the orchestrator takes: give each such lane to a builder session from now on, the work already pushed handed to one from its branch, and close this issue once none stands.",
      ].join("\n"),
    };
  } catch (e) {
    return {
      title: TITLE,
      body: null,
      unread: `what the orchestrator's session committed could not be read: ${oneLine(String(e.message)).slice(0, 200)}`,
    };
  }
}
