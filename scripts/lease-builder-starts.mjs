// Optional observations in the existing lease hand-off (#2524). They carry no lease authority.
import { aLogin, parseBounded } from "./guards.mjs";
import { hostOf, PER_PAGE } from "./lease.mjs";
import { timeOf } from "./moment.mjs";

const prefix = "Builder start: ";
const row = /^Builder start: #([1-9]\d{0,15})(?: (.*))?$/u;

function addStarts(times, note, owner, issued, drafts) {
  const at = timeOf(note?.created_at), body = note?.body;
  if (at === null || timeOf(note.updated_at) !== at || !aLogin(note.user?.login) ||
    note.user.login.toLowerCase() !== owner.toLowerCase() || typeof body !== "string" || body.length > 4000) return;
  for (const line of body.split(/\r?\n/u)) {
    if (!line.startsWith(prefix)) break;
    const match = row.exec(line), n = Number(match?.[1]), draft = drafts.get(n);
    if (!draft) continue;
    const start = timeOf(match[2]);
    // A note that names the PR can first be made when it exists. The start itself precedes its opening.
    const valid = start !== null && issued <= start && start <= draft.opened && draft.opened <= at;
    times.set(n, valid && (!times.has(n) || times.get(n) === start) ? start : null);
  }
}

function observedLease(host, owner) {
  const issues = host.issues(owner);
  if (issues.length !== 1 || !aLogin(issues[0].user?.login)) return null;
  const [issue] = issues, issued = timeOf(issue.created_at);
  if (issued === null || !Number.isSafeInteger(issue.number) || !Number.isSafeInteger(issue.comments) || issue.comments < 1) return null;
  return { issue, issued };
}

// An omitted row can hide a contradictory start. Require complete pages and ordered host times before using a cutoff.
function checkPages(count) {
  let newer = Infinity;
  return (rows, page) => {
    const expected = Math.min(PER_PAGE, count - (page - 1) * PER_PAGE);
    if (rows.length !== expected) throw new Error("incomplete lease comment page");
    for (let i = rows.length - 1; i >= 0; i--) {
      const at = timeOf(rows[i]?.created_at);
      if (at === null || at > newer) throw new Error("undated or out-of-order lease comment");
      newer = at;
    }
  };
}

// Read one unambiguous open lease for the whole sample. Unavailable or incomplete history gives no start evidence.
export function builderStarts(repo, repository, drafts, { owner, gh }) {
  const who = owner ?? (repository.owner?.type === "User" ? repository.owner.login : null);
  if (!drafts.size || repository.has_issues === false || !aLogin(who)) return null;
  try {
    const host = hostOf(repo, gh && (route => parseBounded(gh(route))));
    const observed = observedLease(host, who);
    if (!observed) return null;
    const { issue, issued } = observed;
    const since = new Date(Math.min(...[...drafts.values()].map(d => d.opened))).toISOString();
    const notes = host.comments(issue, since, checkPages(issue.comments)), times = new Map();
    if (notes.short) return null;
    for (const note of notes) addStarts(times, note, who, issued, drafts);
    for (const [n, start] of times) if (start === null) times.delete(n);
    return times.size ? { issue: issue.number, times } : null;
  } catch {
    return null;
  }
}
