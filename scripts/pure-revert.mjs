// Is this pull request a pure revert of the newest merge (floor rule 8; #309, point 1)? Its merger runs it from a
// checkout of the default branch, never from the pull request's own copy, in a clone with the pull request's head
// checked out, as pure-sync.mjs is run; security-review.yml runs it so:
//
//   node <the default branch>/scripts/pure-revert.mjs
//
// It first asks the host whether the head is that of a pull request opened from a branch of the repository itself
// (own-head.mjs), reading nothing of the head where that is not shown, then fetches the default branch, main, from the
// clone's origin. It passes only where the head is one commit whose one parent is main's newest commit, and the head's
// tree is, object for object, the tree of that commit's first parent: the diff is then exactly the reverse of the newest
// merge, and the head restores what main held before it, which the owner had accepted. A head that does more, or less,
// or reverts an older merge, or stands on an older main, is no pure revert, and gets its reviews as any pull request.
// It prints the head it checked, for the merge call's `sha` (`tasks/github-calls.md`), so nothing pushed after the check
// can merge. Git, gh (through own-head.mjs) and Node's own modules; it changes nothing but the clone's FETCH_HEAD.
import "./whole-output.mjs";
import { execFileSync } from "node:child_process";
import { headFrom } from "./own-head.mjs";
import { started } from "./started.mjs";
import { lookOnlyOnPath } from "./workflow-run.mjs";

const SHA = /^[0-9a-f]{40}$/u;
const git = (args, cwd) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 }).trim();
const tried = (args, cwd) => { try { return git(args, cwd); } catch { return null; } };
const short = (sha) => sha.slice(0, 7);
const no = (why) => ({ pure: false, why });

// { pure: true, before } where `head` is a pure revert of `main`'s newest commit in the clone at `cwd`, `before` the
// commit it restores; else { pure: false, why }. `own` is own-head.mjs's answer for the head, asked first.
export function proveRevert({ cwd, head, main, own }) {
  if (!own?.own) return no(own?.why ?? "the head is not shown to come from a branch of the repository");
  if (!SHA.test(head ?? "") || !SHA.test(main ?? "")) return no("the head or the default branch's newest commit could not be read");
  const line = tried(["rev-list", "--parents", "-n", "1", head], cwd)?.split(" ") ?? [];
  if (line[0] !== head || line.length !== 2 || line[1] !== main) {
    return no(`the head is not one commit whose one parent is the default branch's newest commit, ${short(main)}: bring it up to date by a fresh revert of that commit alone`);
  }
  const before = tried(["rev-parse", "--verify", "-q", `${main}^1^{commit}`], cwd);
  if (!before) return no(`the default branch's newest commit, ${short(main)}, has no parent to go back to`);
  const tree = (rev) => tried(["rev-parse", "--verify", "-q", `${rev}^{tree}`], cwd);
  const now = tree(head);
  if (!now || now !== tree(before)) {
    return no(`the head's tree is not that of ${short(before)}, the commit before the default branch's newest, so it is not exactly the reverse of that merge`);
  }
  return { pure: true, before };
}

if (started(import.meta.url)) {
  // (git and gh, started here in a clone whose head may be another's, are looked for on the PATH alone: workflow-run.mjs)
  lookOnlyOnPath();
  const cwd = process.cwd(), head = tried(["rev-parse", "--verify", "-q", "HEAD^{commit}"], cwd);
  const own = head ? headFrom(head, cwd) : null;
  let main = null;
  if (own?.own) main = tried(["fetch", "-q", "--no-tags", "origin", "refs/heads/main"], cwd) === null ? null : tried(["rev-parse", "--verify", "-q", "FETCH_HEAD^{commit}"], cwd);
  const verdict = proveRevert({ cwd, head, main, own: own ?? { own: false, why: "the clone has no head commit" } });
  if (!verdict.pure) {
    console.log(`  NOT PURE ${verdict.why.replace(/[\u0000-\u001f\u007f]/gu, "?")}`);
    console.log("not a pure revert: it gets its reviews as any PR (floor rule 8)");
    process.exit(1);
  }
  console.log(`a pure revert of ${short(main)}: the head restores ${short(verdict.before)}, which main held before it`);
  console.log(`merge it with sha=${head}, the head of an open pull request of ${own.repo} from a branch of it`);
}
