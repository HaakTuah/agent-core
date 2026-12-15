// One review session a revision (tasks/reviews.md, point 1, "One review session a revision, Codex the second"; #2048,
// #2466), counted for the scheduled look (look.mjs, DUE), in every project that takes the core: of the pull requests
// merged into the default branch over the last LOOK_HOURS (lease.mjs's, a day's run of the look with slack), the reviews
// the owner's account posted, as point 3 declares them ("What a posted review declares": a comment whose first line
// opens "Code review:", "Security review:" or "Design check:", a note that none is needed left out), each put on the
// revision its first line names by its whole SHA. It names each revision with more than one code verdict or one
// security verdict, save where Codex gave no sign of that kind before the second post, where the fallback reviewer's second is
// the rule's own;
// and each design check posted after one that declared no blocking finding (point 4: once before the merge, a fix's
// check after a blocking one being point 6's round). Codex gave a sign of a kind on a revision where its review of that
// kind in its summary, a find of that kind or, of its code review, a receipt names that commit; its summary names only
// the newest it read, so an older revision may read as unsigned and be given two, never named wrongly. A review that names no commit is placed on none, and
// counted nowhere, and one mended by posting it anew counts as a second. Counted, not judged: builder and reviewers post under one login (#187), so what asked each review
// is the session's that takes the issue to read. It reads, and fails nothing. gh and Node's own modules.
//
//   node core/scripts/review-sessions.mjs --repo <owner>/<name> [--owner <account>]
//       what the look's issue would say now, the reviews posted by <account> (the repository's owner where none is named)
import { aLogin, aRepository, oneLine } from "./guards.mjs";
import { ghApi, pagesOf } from "./labels.mjs";
import { closedPage, defaultBranch } from "./pull-pages.mjs";
import { timeOf } from "./moment.mjs";
import { LOOK_HOURS } from "./lease.mjs";
import { RECEIPT, REVIEWED, blockingOf, codexFind, postedKind } from "./review-comments.mjs";
import { codexState, codexs } from "./review-codex.mjs";
import { named } from "./review-stands.mjs";
import { started } from "./started.mjs";
import { own as ownMend } from "./own-mend.mjs";

export const TITLE = "Reviews past one session a revision";
const HOUR = 3600000;

// Whether Codex gave a sign of a kind of review ("code" or "security") on a commit, from a pull request's issue
// comments and inline ones: of its code review, its receipts (whose commit may be named short); of either, its
// summary's review of that kind (which names only the newest it read) and its finds of that kind. A sign has to
// precede the second posted verdict. The app edits its summary in place, so date its contents by the last edit.
export function codexSigned(issueComments, inline) {
  const signs = { code: [], security: [] };
  const add = (kind, sha, date) => {
    const at = timeOf(date);
    if (at !== null && typeof sha === "string" && /^[0-9a-f]{7,40}$/iu.test(sha)) signs[kind].push({ sha: sha.toLowerCase(), at });
  };
  const { state, at, body } = codexState(issueComments);
  if (state) {
    const changed = at ?? issueComments.find(c => codexs(c) && c.body === body)?.created_at;
    add("code", state.code_review?.commit_sha, changed);
    add("security", state.security_review?.commit_sha, changed);
  }
  for (const c of issueComments) if (codexs(c) && RECEIPT.test(c.body)) add("code", REVIEWED.exec(c.body)?.[1], c.created_at);
  for (const c of [...inline, ...issueComments]) {
    const find = codexFind(c);
    if (find) add(find.review, c.original_commit_id ?? c.commit_id, c.created_at);
  }
  return (kind, sha, before = Infinity) => signs[kind].some(s => s.at < before && sha.startsWith(s.sha));
}

// The owner's posted reviews of one pull request, oldest first, counted: { per: Map(sha => { sha, code, security, second }),
// designs } (designs: the design checks posted after one that declared no blocking finding).
function counted(issueComments, owner) {
  const mine = c => String(c?.user?.login ?? "").toLowerCase() === owner.toLowerCase();
  const posted = issueComments.filter(c => mine(c) && typeof c.body === "string").sort((a, b) => (timeOf(a.created_at) ?? 0) - (timeOf(b.created_at) ?? 0));
  const per = new Map();
  let passed = false, designs = 0;
  for (const c of posted) {
    const kind = postedKind(c.body);
    if (kind === "design") { if (passed) designs++; if (blockingOf(c.body) === 0) passed = true; continue; }
    const sha = (kind === "code" || kind === "security") && named(c.body)[0];
    if (!sha) continue;
    const r = per.get(sha) ?? { sha, code: 0, security: 0, second: {} };
    r[kind]++;
    if (r[kind] === 2) r.second[kind] = timeOf(c.created_at) ?? -Infinity;
    per.set(sha, r);
  }
  return { per, designs };
}

const KINDS = ["code", "security"];

// What one pull request's posted reviews hold past the rule: { revisions: [{ sha, code, security, allowed: { code,
// security } }], designs }. `inline` is read only where a revision would be past one and its issue comments show no
// sign of Codex's of that kind on it.
export function pastOne(issueComments, owner, inline = () => []) {
  const { per, designs } = counted(issueComments, owner);
  const over = [...per.values()].filter(r => r.code > 1 || r.security > 1);
  if (!over.length) return { revisions: [], designs };
  let signed = codexSigned(issueComments, []);
  const earlier = (r, k) => signed(k, r.sha, r.second[k]);
  if (over.some(r => KINDS.some(k => r[k] > 1 && !earlier(r, k)))) signed = codexSigned(issueComments, inline());
  const revisions = over.map(r => ({
    sha: r.sha, code: r.code, security: r.security,
    allowed: Object.fromEntries(KINDS.map(k => [k, earlier(r, k) ? 1 : 2])),
  })).filter(r => KINDS.some(k => r[k] > r.allowed[k]));
  return { revisions, designs };
}

// The pull requests merged into `branch` since `from` (a time in ms), newest updated first, of at most 10 pages: a pull
// request is updated when it merges, so a page whose last update is older than `from` ends the reading.
export function mergedSince(repo, branch, from, gh = ghApi) {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const rows = closedPage(repo, page, gh);
    out.push(...rows.filter(p => p && typeof p === "object" && Number.isSafeInteger(p.number) && p.base?.ref === branch && (timeOf(p.merged_at) ?? -Infinity) >= from));
    if (rows.length < 100 || (timeOf(rows.at(-1)?.updated_at) ?? -Infinity) < from) break;
  }
  return out.sort((a, b) => a.number - b.number);
}

// What the issue says of what was found: [{ number, revisions, designs }].
export function body(found) {
  const one = (r, k) => `${r[k]} ${k} verdict${r[k] === 1 ? "" : "s"} (${r.allowed[k]} given: Codex gave ${r.allowed[k] === 1 ? "a sign" : "no sign, so the fallback reviewer's is the second"})`;
  const verdicts = r => ["code", "security"].filter(k => r[k] > r.allowed[k]).map(k => one(r, k)).join(", ");
  return [
    `Over the last ${LOOK_HOURS} hours, merged pull requests had more review sessions than \`tasks/reviews.md\` gives: point 1, "One review session a revision, Codex the second", one code and one security verdict a revision, from the revision's reviewer, and a second of a kind only from the fallback reviewer where Codex gave no sign of that kind on it; point 4, one design check before the merge, a second only to check a blocking one's fix (\`core/scripts/review-sessions.mjs\`, which the look runs):`,
    "",
    "A sign counts only if it came before the second posted verdict of that kind on that revision. For an edited summary the last edit dates the sign.",
    "",
    ...found.flatMap(f => [
      ...f.revisions.map(r => `- #${f.number}, revision ${r.sha.slice(0, 12)}: ${verdicts(r)}`),
      ...(f.designs ? [`- #${f.number}: ${f.designs} design check${f.designs === 1 ? "" : "s"} after one that found nothing blocking`] : []),
    ]),
    "",
    "A review mended by posting it anew (point 3, \"What a posted review declares\") counts here as a second: the session that takes this passes over each such. A task the orchestrator takes: find, from these pull requests' comments and the briefs that started their reviewers, what asked the sessions past the rule, and mend that cause (a brief, a script) in a lane of its own. The look closes this issue once a day's merges hold none.",
  ].join("\n");
}

// The scheduled look's reader (look.mjs, DUE): its issue, its body null where none of the day's merges holds a review
// past the rule, so the look closes it, and `unread` where GitHub did not answer, so it stands as it is; null where no
// repository is named. The reviews counted are those the owner's account posted, the repository's owner where the
// look names none.
export function dueIssue({ repo, owner, at }, gh = ghApi) {
  if (!aRepository(repo ?? "")) return null;
  const who = aLogin(owner) ? owner : repo.split("/")[0];
  try {
    const from = (timeOf(at) ?? Date.now()) - LOOK_HOURS * HOUR;
    const branch = defaultBranch(repo, gh);
    const found = [];
    for (const p of mergedSince(repo, branch, from, gh)) {
      const got = pastOne(pagesOf(`repos/${repo}/issues/${p.number}/comments`, gh), who, () => pagesOf(`repos/${repo}/pulls/${p.number}/comments`, gh));
      if (got.revisions.length || got.designs) found.push({ number: p.number, ...got });
    }
    return found.length ? { title: TITLE, owner: false, body: body(found) } : { title: TITLE, body: null };
  } catch (e) { return { title: TITLE, body: null, unread: `the reviews of the day's merged pull requests could not be read: ${oneLine(String(e?.message ?? e)).slice(0, 200)}` }; }
}

function main(argv) {
  const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const repo = opt("--repo"), owner = opt("--owner") ?? String(repo).split("/")[0];
  if (!aRepository(repo ?? "") || !aLogin(owner)) { console.error(ownMend`FAIL: no repository was named, or the owner is no account's login. Mend: run node core/scripts/review-sessions.mjs --repo <owner>/<name> [--owner <account>]`); return 1; }
  const d = dueIssue({ repo, owner, at: new Date().toISOString() });
  console.log(d.unread ? `Not read: ${d.unread}` : d.body ?? `None: no pull request merged over the last ${LOOK_HOURS} hours holds a review past the rule.`);
  return 0;
}

if (started(import.meta.url)) process.exitCode = main(process.argv.slice(2));
