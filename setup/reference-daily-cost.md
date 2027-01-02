# Daily cost from supplied records

Run `node core/scripts/daily-cost.mjs` with a private JSON export on stdin.
Omit `core/` in the core itself. It reads no account, host, transcript or saved tally.
Use records already at hand. No job, collection or storage is required.

## Supply a day

Use UTC. The report groups merged PRs and their earlier successful work on **merge day**.
An unmerged PR uses its update date. Other comments, including hand-offs and failed
or abandoned attempts, use their posting date. Issues use creation and latest closure.
This measures reported work. Token use may span other days. Recompute from the
same snapshot when comparing days. Never add reports from successive exports.

For example, in a trusted launcher with the [original native report](reference-checks.md#pull-requests-and-outcomes)
as JSON text and a matching published builder line, send this in memory.
Use the repo's own pull list, issue list and issue comments, as for the outcomes report.
Here the launcher knows that the reported work belonged only to this PR and
overlapped no other session in the export.

```js
import { execFileSync } from "node:child_process";

const proof = { report, disjoint: true, dedicated: true };
const { number, user, head, merged_at, updated_at, body, comments } = pull;
const record = { number, user: { login: user.login }, head: { repo: { full_name: head?.repo?.full_name } },
  merged_at, updated_at, body, comments, proof };
const notes = replies.map(({ id, user, created_at, updated_at, body }) =>
  ({ issue: number, id, user: { login: user.login }, created_at, updated_at, body }));
const input = JSON.stringify({ version: 1, day: "2026-12-14",
  repositories: [{ repo, pulls: [record], issues: [], comments: notes }] });
const reportText = execFileSync(process.execPath, ["core/scripts/daily-cost.mjs"],
  { input, encoding: "utf8", env: {}, stdio: ["pipe", "pipe", "pipe"] });
```

- Supply each `repo` once as `owner/name`. Set `owner` beside it if the posting login differs.
  For each issue include `number`, `created_at` and `closed_at` (null while open).
  A host issue list may include PR copies with an object in `pull_request`. Their numbers
  and repeated versions are checked before exclusion. Supplying both a PR and an ordinary
  issue for one number is a conflict. Attach comments by item number in `issue`. Supply all issue comments
  for a PR and its host `comments` count for a review ratio. Use null for a missing body.
- Only the owner's same-repository PR description and original owner comments supply usage.
  Report a session with its existing line at the end, before any signature.
  Builder descriptions and review openers identify the usual roles. On other comments or
  a PR description add a known `role` (builder, helper, reviewer, orchestrator or unknown).
  For an attempt or transition add `outcome` (retry, failed, abandoned, stopped or handoff).
  A handoff defaults to orchestrator. Keep known records even when they lack a cost line.
- To include lease hand-overs without annotations, optionally keep the issue's host
  `title`, `user.login` and `labels` array with each label's `name`. The issue must have
  the lease title and label and the owner must have opened it. An unedited owner comment
  from issue creation onward must match the lease script's entire hand-over message.
  With no `role`, `outcome` or `proof` supplied, this counts once per comment ID as
  `handoff` on the posting day, under coordination with missing usage. Renewals do
  not qualify. This identifies a recorded transition only. It cannot establish who
  held the lease, that a session ended or that a successor started.
- Add `proof` only from independent launcher evidence, never from a post.
  Use the unchanged JSON text for a Codex thread, thread estimate or projected Claude SDK result.
  For a fresh [exec turn](reference-codex-exec-usage.md) or a historical helper use
  `{ session, line, disjoint, dedicated }` with the private launch UUID and original generated line.
  Keep the inputs local. Exclude credentials, conversations and unnecessary fields.
- Confirm `disjoint` only when each different identity covers separate work, including
  helpers, resumes and forks. An ID alone cannot establish this. Confirm `dedicated` only
  for a single task. Otherwise a known subtotal stays unallocated. Coordination always
  stays separate. Omit proof where unavailable.

Run the command on a consistent snapshot. An unreadable batch, duplicate JSON key
or conflicting item stops the tally with a generic error. The export is bounded at
4 MiB, 10 JSON levels and 10,000 repositories and records combined.

## Read the result

Compare core and projects separately. Claude reports are original code, security and
design comments with the usual closing separator and Claude Code signature on merged PRs. Missing threads,
edits or unclear attribution leave the ratio unknown. Counts describe only supplied records.
Repeated identical pages count once. Conflicting versions require a consistent export.

In totals and in each group, `attempts` counts records by outcome, including the
lease hand-overs identified above.
Two comments with different IDs reporting the same failed session add two to
`attempts.failed` even when its tokens count once. Zero means no matching record.
`missing` counts records with neither a recognized cost line nor proof. Work absent
from the export adds nothing to either count. The number of distinct attempts
and overall coverage remain unknown.

Each role and work group shows record coverage. Missing lines, unverified selections,
unbound public readings and uncertain evidence contribute no tokens. Compatible snapshots
of one session count once at the latest post. Each record still counts toward coverage.
A change of day, item, role, source or work category leaves the session unresolved.

The reader compares each native group privately by model, effort and speed. Reordering
groups is harmless. Later reports may add groups or reveal withheld counts. A missing
group, a decreasing or lost measurement within one, or different measurements at the
same instant leave the session unresolved even if the public totals agree. A withheld
count in a new group leaves that subtotal unknown.

Increases must also fit together. For example, seven more cache reads cannot fit in
one more input token. Only counters present in both snapshots have a measurable
increase. The reader uses these differences to check consistency and counts the
latest supported snapshot once. It never assigns a difference to a task.

Observed tokens, account estimates and historical reports are separate subtotals.
Input includes cache, output includes reasoning. Null means unknown. Missing work,
actual spend and remaining allowance cannot be derived from these subtotals.
