// The commits a project's default branch already holds under an address that is no no-reply one, counted once in the sync's
// report (floor rule 11; #460, point 2). The personal-terms check fails the new commits of a pull request only
// (personal-terms.yml, its step "own commits"), and history is not rewritten, so what stood before is told, as a number, to
// whoever reads the sync that brings the check: never an address or a commit, a number alone, which a public pull
// request's description may hold. It reports and fails nothing (core-changes/projects.md of the core, "Nothing locks a
// project"). The form of an address is the workflow's, held equal to it by tests/history-addresses-test.mjs. Git and Node's
// own modules.
//
//   node core/scripts/history-addresses.mjs                                   from a project's root: the count, of the commits HEAD holds
//   node core/scripts/history-addresses.mjs --since <SHA> --fetched <dir>     the count where the check is new since that commit of
//                                                                             the core, read from the bare repository <dir>
//                                                                             (the sync's report), else nothing
import { execFileSync } from "node:child_process";
import { inBare } from "./releases.mjs";
import { started } from "./started.mjs";

// The address of an account's no-reply form, case ignored, as personal-terms.yml's `form` writes it (grep -E), and the two
// others it allows: GitHub's own and an agent tool's own.
export const FORM = "^([0-9]+[+])?[a-z0-9][a-z0-9-]{0,38}(\\[bot\\])?@users[.]noreply[.]github[.]com$";
export const ALLOWED = ["noreply@github.com", "noreply@anthropic.com"];
export const GITHUB = "noreply@github.com";
// The note that brought the check; where the core's copy at the old pin holds it, the check is not new.
export const NOTE = "setup/sync-notes/820-a-commit-s-address-a-no-reply-one.md";

const noReply = address => new RegExp(FORM, "i").test(address) || ALLOWED.includes(address.toLowerCase());

// How many commits of `rev` carry, in their author line or committer line, an address that is no no-reply one. A commit
// GitHub made (its committer line GitHub's own) is left out: its author line is the profile address GitHub writes, which
// rule 11 excepts.
export function count(rev = "HEAD", cwd = process.cwd()) {
  const log = execFileSync("git", ["log", "--format=%ae%x09%ce", rev, "--"], { cwd, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] });
  let n = 0;
  for (const line of log.split("\n")) {
    if (!line) continue;
    const [author, committer = ""] = line.split("\t");
    if (committer.toLowerCase() === GITHUB ? !noReply(committer) : !noReply(author) || !noReply(committer)) n++;
  }
  return n;
}

// Whether the check is new since `since`: its note is not in the core's copy at that commit. Said not read (null) where
// the core is not at hand to read it from.
export function isNew(since, fetched) {
  if (!since) return true;
  if (!fetched || !/^[0-9a-f]{40}$/u.test(since)) return null;
  try { inBare(fetched, ["cat-file", "-e", `${since}:${NOTE}`]); return false; } catch (e) { return /Not a valid object name|does not exist|exists on disk, but not in/u.test(String(e.stderr)) ? true : null; }
}

export function main(args) {
  const at = flag => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
  if (args.includes("--since") && isNew(at("--since"), at("--fetched")) !== true) return 0;
  let n;
  try { n = count(); } catch { return 0; }
  if (n) console.log(`${n} ${n === 1 ? "commit" : "commits"} already on this branch ${n === 1 ? "carries" : "carry"} an address in the author or committer line that is no no-reply one (floor rule 11): ${n === 1 ? "it is" : "they are"} left as ${n === 1 ? "it stands" : "they stand"}, since history is not rewritten, and the personal-terms check fails the new commits of a pull request only.`);
  return 0;
}

if (started(import.meta.url)) process.exitCode = main(process.argv.slice(2));
