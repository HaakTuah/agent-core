// The commits a project's default branch already holds under an address that is no no-reply one, counted once in the sync's
// report (floor rule 11; #460, point 2). The personal-terms check fails the new commits of a pull request only
// (personal-terms.yml, its step "own commits"), and history is not rewritten, so what stood before is told, as a number, to
// whoever reads the sync that brings the check: never an address or a commit, a number alone, which a public pull
// request's description may hold. It reports and fails nothing (core-changes/projects.md of the core, "Nothing locks a
// project"). The form of an address is the core's workflow's (the one a project's own `personal-terms.yml` calls), read
// from its text in the core, or in the copy a project holds, beside this script (one fact, one place), so a project is
// counted by the check it runs; where that text is not read, it says nothing.
// The count is a lower bound: it leaves out a commit GitHub made as the workflow does, but without a signature's check.
// In a shallow clone, which holds a part of the history, the count is said not made, with the mend of shallow.mjs (#1027).
// Git, Node's own modules and the one reader of files (own-read.mjs).
//
//   node core/scripts/history-addresses.mjs                                   from a project's root: the count, of the commits its main holds
//   node core/scripts/history-addresses.mjs --since <SHA> --fetched <dir>     the count where the check is new since that commit of
//                                                                             the core, read from the bare repository <dir>
//                                                                             (the sync's report), else nothing
import { gitExec } from "./git-entry.mjs";
import { coreText } from "./own-read.mjs";
import { inBare, plainEnv } from "./releases.mjs";
import { shallowGap } from "./shallow.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

// The core's workflow that holds the form of an address and the addresses allowed, and GitHub's own, whose commits it
// excepts.
export const WORKFLOW = ".github/workflows/personal-terms.yml";
export const GITHUB = "noreply@github.com";
// This report's own script; where the core's copy at the old pin holds it, the count has been said already (the check's
// note is older than the report, and a project that took the check has not had its count).
export const FEATURE = "scripts/history-addresses.mjs";

// The form of an account's no-reply address (case ignored) and the other addresses allowed, as the workflow's `form=` and
// `allowed=` write them (grep -E and -F), read from the text of the core's workflow, the copy's beside this script; null
// where that is not read or does not hold both.
export const workflowText = () => {
  try {
    return coreText(WORKFLOW);
  } catch {
    return null;
  }
};
export function rules(text = workflowText()) {
  if (text === null) return null;
  const form = /^\s*form='([^'\n]+)'\s*$/mu.exec(text)?.[1],
    allowed = /^\s*allowed='([^']+)'\s*$/mu.exec(text)?.[1];
  if (!form || !allowed) return null;
  let re;
  try {
    re = new RegExp(form, "i");
  } catch {
    return null;
  }
  const others = allowed
    .split("\n")
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);
  return { noReply: (address) => re.test(address) || others.includes(address.toLowerCase()) };
}

// How many commits of `rev` carry, in their author line or committer line, an address that is no no-reply one by
// `noReply` (rules, above). A commit GitHub made (its committer GitHub, at GitHub's own address) is left out: its author
// line is the profile address GitHub writes, which rule 11 excepts.
export function count(rev = "HEAD", cwd = process.cwd(), { noReply } = rules() ?? {}) {
  if (!noReply) return 0;
  const log = gitExec(["log", "--format=%ae%x09%ce%x09%cn", rev, "--"], {
    cwd,
    env: plainEnv(),
    encoding: "utf8",
    maxBuffer: 1 << 28,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let n = 0;
  for (const line of log.split("\n")) {
    if (!line) continue;
    const [author, committer = "", name = ""] = line.split("\t");
    const github = committer.toLowerCase() === GITHUB && name === "GitHub";
    if (!github && (!noReply(author) || !noReply(committer))) n++;
  }
  return n;
}

// Whether the report is new since `since`: its script is not in the core's copy at that commit. Said not read (null) where
// the core is not at hand to read it from.
export function isNew(since, fetched) {
  if (!since) return true;
  if (!fetched || !/^[0-9a-f]{40}$/u.test(since)) return null;
  try {
    inBare(fetched, ["cat-file", "-e", `${since}:${FEATURE}`]);
    return false;
  } catch (e) {
    return /Not a valid object name|does not exist|exists on disk, but not in/u.test(
      String(e.stderr),
    )
      ? true
      : null;
  }
}

// The ref of the project's main, as the sync reads it (origin's, else the local one), so that what a sync branch adds is not
// counted as what already stands; null where neither holds a commit, as in a project with no main yet.
export function landed(cwd = process.cwd()) {
  for (const ref of ["refs/remotes/origin/main", "refs/heads/main"]) {
    try {
      gitExec(["rev-parse", "--verify", "-q", `${ref}^{commit}`], { cwd, stdio: "ignore" });
      return ref;
    } catch {
      /* the next */
    }
  }
  return null;
}

export function main(args) {
  const at = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  if (args.includes("--since") && isNew(at("--since"), at("--fetched")) !== true) return 0;
  const main = landed(),
    found = rules();
  let n,
    gap = null;
  try {
    gap = main && found ? shallowGap(null, process.cwd()) : null;
    n = main && found && !gap ? count(main, process.cwd(), found) : 0;
  } catch {
    return 0;
  }
  // (a shallow clone holds a part of the history, and a count from it would be told as the whole count, once: said not made)
  if (gap)
    console.log(
      `The commits the default branch already holds under an address that is no no-reply one (floor rule 11) could not be counted: ${gap.replace(/ the command again$/u, " node core/scripts/history-addresses.mjs from the project's root")}.`,
    );
  if (n)
    console.log(
      `${n} ${n === 1 ? "commit" : "commits"} already on the default branch ${n === 1 ? "carries" : "carry"} an address in the author or committer line that is no no-reply one (floor rule 11): ${n === 1 ? "it is" : "they are"} left as ${n === 1 ? "it stands" : "they stand"}, since history is not rewritten, and the personal-terms check fails the new commits of a pull request only.`,
    );
  return 0;
}

if (started(import.meta.url)) process.exitCode = main(process.argv.slice(2));
