// #3193. Read committed trees before a core submission or merge, never the working
// copy's version of the record. The status has only a separate snapshot of PR files.
// Neither reading verifies the host's current refs or grants publication authority.
import { CORE, CORE_ID } from "./core-address.mjs";
import { gitSync } from "./git-entry.mjs";
import { pathList } from "./git-paths.mjs";
import { aCommit } from "./guards.mjs";
import { repoOf } from "./inbox.mjs";
import { own } from "./own-mend.mjs";
import { guardProcess } from "./revision.mjs";
import { TRIAL } from "./trial-path.mjs";
guardProcess();

const held = own`#3193 trial record held. Mend: keep the record local and remove its change from the proposal or result`;
const unknown = own`#3193 record scope unknown. Mend: verify the core, current main, proposal and any merge result before acting`;
const affects = name => name === TRIAL || TRIAL.startsWith(name + "/") || name.startsWith(TRIAL + "/");

function git(...args) {
  const r = gitSync(["--no-replace-objects", ...args], { timeout: 10000, maxBuffer: 1 << 24, caught: true,
    env: { ...process.env, GIT_NO_LAZY_FETCH: "1" }, stdio: ["ignore", "pipe", "pipe"] });
  if (r.status !== 0 || r.error || r.stderr.length) throw new Error(unknown);
  return r.stdout;
}

// Count both ends of moves without rename heuristics. Git includes mode-only changes.
function changes(from, to) {
  const paths = pathList(git("diff", "--name-only", "-z", "--no-relative", "--no-renames", "--ignore-submodules=none", from, to, "--"));
  return !paths ? unknown : paths.some(affects) ? held : null;
}

// Main-only edits are outside the proposal. At merge they must survive in the
// result for this pair. Only the actor can verify which tree the host will use.
export function trialPath(args, merge = false) {
  const [base, head, result] = args;
  if (args.length !== (merge ? 3 : 2) || !args.every(aCommit))
    return own`#3193 revisions missing. Mend: supply full main and head commit IDs, plus the result commit for --trial-merge`;
  try {
    const origin = git("config", "--get-all", "remote.origin.url").toString();
    if (repoOf(origin)?.toLowerCase() !== CORE.toLowerCase()) return unknown;
    const refs = git("rev-parse", "--is-shallow-repository", "HEAD", "refs/remotes/origin/main", head + "^{commit}");
    if (refs.toString() !== `false\n${base}\n${base}\n${head}\n`) return unknown;
    const fork = git("merge-base", "--all", base, head).toString().trim();
    if (!aCommit(fork)) return unknown;
    const stop = changes(fork, head);
    if (stop || !merge) return stop;
    const parents = git("rev-list", "-1", "--parents", result, "--").toString();
    if (parents !== `${result} ${base} ${head}\n`) return unknown;
    return changes(base, result);
  } catch { return unknown; }
}

// A previous name is essential on a move. A copy leaves its source unchanged.
const states = new Set(["added", "removed", "modified", "renamed", "copied", "changed", "unchanged"]);
function changedNames(row) {
  const name = row?.filename, old = row?.previous_filename;
  if (typeof name !== "string" || !name || !states.has(row.status)) return null;
  if ((row.status === "renamed" || old !== undefined) && (typeof old !== "string" || !old)) return null;
  return old && row.status !== "copied" ? [name, old] : [name];
}

function fileScope(pages, count) {
  if (!Array.isArray(pages) || !pages.every(Array.isArray)) return unknown;
  const files = pages.flat(), names = new Set();
  if (!files.length || files.length !== count) return unknown;
  for (const row of files) {
    const paths = changedNames(row);
    if (!paths || names.has(paths[0])) return unknown;
    names.add(paths[0]);
    if (paths.some(affects)) return held;
  }
  return null;
}

// Only the core's own workflow on GitHub.com. Never infer this from a project's
// files or a claim in a comment. Pull base.sha can lag the default branch.
export function trialStatus(pull, pages, env) {
  if (env.SERVER !== "https://github.com") return null;
  const repo = pull.base?.repo, here = env.REPO?.toLowerCase() === CORE.toLowerCase();
  if (!here && repo?.id !== CORE_ID && repo?.full_name !== CORE) return null;
  if (!here || env.ROOT !== "." || env.DEFAULT !== "main" || pull.base?.ref !== "main" || repo?.default_branch !== "main"
    || repo.id !== CORE_ID || repo.full_name !== CORE || !aCommit(env.REVIEW_BASE)) return unknown;
  return fileScope(pages, pull.changed_files);
}
