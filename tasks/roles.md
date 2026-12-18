# Who does what

Read at its start by the orchestrator, and to assign roles, builders or reviewers: the kind `role`.

Issue numbers refer to agent-core.

**The roles, by what they do:** the orchestrator starts builder sessions and hands out lines
(`roles/orchestrator.md`); a builder builds one line to its merge; the session that syncs the core moves the copy
(`roles/shared/work-flow.md`, "Sessions"); a reviewer checks the change and its protections (`tasks/reviews.md`);
the fallback reviewer fills a gap. Design can be part of the same reading. The stand-in and planning design
judge or plan against the owner's words. The auditor reads what stands, changing nothing (`roles/auditor.md`).

**A file for each role** (#304). Each role starts with the floor's `security.md`, its file
in `roles/` and shared files listed there under "Reads at its start:". Nothing changes it.
Rule writers put rules for one role in its file, shared rules in one file those roles name.
For each neighbour, give only what passes both ways in one line in the role's file.
Task modules stay separate (builders read different ones for bugs and features).
Sessions without a file here (helper, planning design, escalation) read only what their brief names.
Reason: roles read each other's rules at every start. Held by `scripts/size.mjs` (start caps)
and `scripts/reading.mjs --check` (missing starts). Nothing checks placement yet.

**Tools are preferences** (#249). Assign the preferred eligible tool. The one condition that changes it
is unavailability. For combined review including design use the revision and fallback row (`tasks/reviews.md`, point 1).
App rows apply only to hosted reviews.

| Role | Preferred | When it is not at hand |
| --- | --- | --- |
| Adviser, orchestrator, the session that syncs the core | Claude | any tool the owner has |
| Builder | as "The builders" says (`roles/orchestrator.md`) | the next tool there |
| Code reviewer | a tool that cannot build here (Codex's app, then Copilot's), then a builder of a tool other than the builder's | the fallback reviewer |
| Security reviewer | Codex's app, which starts by itself (floor rule 8) | the fallback reviewer |
| Revision's and fallback reviewers | a fresh, independent session qualified for the duty | another qualified session, else the duty stays open |
| Design check, stand-in, auditor, planning design | Claude | the strongest tool at hand |

- Manifest "Tools" rows override defaults except "Builder", which breaks expected cost ties.
  Without it, break ties by most past builds (`scripts/tools-read.mjs`, #481).
- Even with a preference check current capability, access, authority, usage and qualifications
  by duty. One tool can fill all roles or several can share them under one coordinator.
  Keep independent sessions distinct (`tasks/reviews.md`, points 1 and 7).
- If a tool is missing, unset, disabled for the duty, out of usage or silent (point 2),
  the assigner switches affected duties to the next eligible session. Check who still owns
  live work. Verify authority, revision, decisions, holds, proof and next action from the
  branch, PR and any lease before resuming (`tasks/tools.md`). Hold only uncovered steps.
- Reason: provider limits stalled work. Held by nothing yet. Past reviews cannot prove access.

**No session reviews its own work:** the session that reviews a change is never the session that wrote it. It does not
mean a second tool is needed: a fresh session of the same tool serves. Reason: a reviewer that wrote the change reads
its own intent instead of the diff. Held by nothing yet: builder and reviewer post under one login (#187).

**The rules name tiers, never a model** (#467). Assign by duty and risk.
Support inherits no tier from a parent, path, queue label or review stance.

| Tier | Its jobs | Effort |
| --- | --- | --- |
| Strongest | main lane, design readings, *hard work*, orchestrator, adviser, revision's and fallback reviewers, design and leanness checks, stand-in, auditor, choice's challenger, blind picker and judge, first escalation, helpers needing design judgement | high |
| Middle | routine lanes (polish, docs, splits, tests) and parallel helpers (`tasks/helpers.md`) | builders high, helpers medium (hard work high) |
| Light | search | low |
| Scarce top | planning design, final escalation, work the owner assigns by name | high |

Keep qualifications, pins, project overrides and dated tool maps.
Across providers use owner preference, else models passing staged cases.
Match offered IDs and efforts exactly. Prefer suitable native family aliases and current
family models, never by version alone. The one condition that changes it: no match,
discovery or control. Use permitted qualified fallbacks by duty, even automatic.

Choose by demonstrated task quality, reliability, latency and effective subscription use.
Count retries, rework, parallel attempts and provider quota multipliers. Before escalating,
weigh more effort on a cheaper model. Require proportionate evidence of added benefit
for routine costlier use. Reassess on material model, mode, capability, effort, result, price or
quota changes. Reuse evidence. PRs and comparisons keep tool and exact IDs. Separate
requested, inherited and verified settings (else unknown). On matched work vary model,
effort, specialist mode or observations singly if possible. Compare quality even without costs.
Reason: defaults age. Price, recency and rank prove no advantage.
Held in part by `scripts/general.mjs`, `scripts/tools-offer.mjs`
and `tests/tools-offer-test.mjs`.

**Planning design** is asked at most once per task (its PR says when it was), when it needs a new or better plan.

**Escalation:** what has beaten a builder twice may go to a fresh solver; the builder applies and checks the answer.
