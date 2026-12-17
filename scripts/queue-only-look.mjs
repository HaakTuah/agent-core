// "One queue-only pull request at a time" (roles/orchestrator.md). GitHub has no rule joining
// open pull requests to the current lease. Use the look's list and full checkout, never a
// branch name or a later read of a moving head. No claim about unmarked sessions or earlier holders.
import { gitIn, sessionsOf } from "./built-itself.mjs";
import { aLogin, aRepository } from "./guards.mjs";
import { holding, lookLease, unread } from "./lease.mjs";
import { progressRead } from "./look-pulls.mjs";
import { BASE_FORM } from "./pr-waits.mjs";
import { OPEN_PAGES } from "./stalled.mjs";

export const TITLE = "Several queue-only pull requests name the current lease holder";
const hash = s => typeof s === "string" && BASE_FORM.test(s);

// Use the PR's own base. Count both paths of a rename, skip merges and exclude the base's
// history. The newest non-merge message alone can miss the session or belong to the base.
function queueOnly(git, { baseSha, sha }, progress, holder) {
  if (!hash(baseSha) || !hash(sha)) return null;
  const paths = git("diff", "--no-renames", "--ignore-submodules=none", "--name-only", "-z", "--merge-base", baseSha, sha, "--");
  if (paths === null) return null;
  if (paths !== progress + "\0") return false;
  const messages = git("log", "--no-merges", "--fixed-strings", `--grep=${holder}`, "-z", "--format=%B", `${baseSha}..${sha}`, "--");
  if (messages === null) return null;
  return messages.split("\0").some(m => sessionsOf(m).includes(holder));
}

// Two known matches suffice to report. Closing the issue needs a complete reading.
function matching(pulls, git, progress, holder) {
  if (!Array.isArray(pulls) || pulls.length >= OPEN_PAGES * 100) throw new Error("incomplete list");
  const own = pulls.filter(p => p?.own === true);
  const numbers = new Set(own.map(p => p.number));
  if (numbers.size !== own.length || own.some(p => !Number.isSafeInteger(p.number) || p.number < 1)) throw new Error("bad number");
  const found = [];
  let incomplete = pulls.some(p => typeof p?.own !== "boolean");
  if (own.length >= 2) {
    if (git("rev-parse", "--is-shallow-repository")?.trim() !== "false") throw new Error("incomplete history");
    for (const pull of own) {
      const matches = queueOnly(git, pull, progress, holder);
      if (matches === null) incomplete = true;
      if (matches) found.push(pull.number);
    }
  }
  if (incomplete && found.length < 2) throw new Error("missing comparison");
  return { found: found.sort((a, b) => a - b), incomplete };
}

export function dueIssue(ctx, host = undefined, git = gitIn(process.cwd())) {
  if (!aRepository(ctx.repo)) return null;
  const clear = { title: TITLE, body: null };
  try {
    if (!aLogin(ctx.owner)) throw new Error("missing owner");
    const { issue, entries, rows, now } = lookLease(ctx, host);
    if (!issue) return clear;
    if (!Array.isArray(rows) || unread(rows, entries)) throw new Error("incomplete lease");
    const lease = holding(entries, now);
    if (lease?.at > now || lease?.noteAt > now) throw new Error("lease changed after the look started");
    if (!lease?.fresh || !lease.holder || lease.handedTo) return clear;
    const { file, unread: misplaced } = progressRead(ctx.manifest, () => "");
    if (misplaced) throw new Error("missing progress file");
    const { found, incomplete } = matching(ctx.pulls, git, file, lease.holder);
    if (found.length < 2) return clear;
    return {
      title: TITLE, owner: false,
      body: [
        `These open pull requests change only the progress file and have commits naming the current lease holder's session: ${found.map(n => `#${n}`).join(", ")}.`,
        ...(incomplete ? ["Some other open pull requests could not be checked."] : []),
        "",
        'Keep the lines together in one pull request and add new lines there (roles/orchestrator.md, "One queue-only pull request at a time").',
      ].join("\n"),
    };
  } catch {
    return { ...clear, unread: "the lease, open pull requests or their history could not be read" };
  }
}
