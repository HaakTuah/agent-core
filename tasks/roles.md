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

**Tools are preferences** (#249). Follow owner choices and manifest "Tools" preferences among
eligible sessions. Otherwise assign each duty at full quality for least expected total cost.
"Builder" breaks cost ties only, else most past builds (`scripts/tools-read.mjs`, #481).
Combined reviews including design use the revision row (`tasks/reviews.md`, point 1).

- Check current capability, access, authority, usage and qualifications. One provider can cover
  all duties. Keep one accountable orchestrator. Compare providers for orchestration,
  architecture, implementation and review, reversing roles where results justify it.
- For builders use "The builders" (`roles/orchestrator.md`). Keep required code, design and
  security reviews by fresh independent readers and fallbacks (`tasks/reviews.md`,
  points 1–3 and 7). Apps serve hosted reviews only. Wait for and read automatic reviews
  that start (floor rule 8). Never request or await disabled reviews.
- Apply equal risk criteria to incumbents and alternatives. On upgrade reassess affected
  rejections including owner decisions under "Each tool's part" (`tasks/tools.md`).
  Only owners reverse their bans. A use ban alone allows reassessment.
- The one condition that changes it is unavailability (missing, unset, disabled, exhausted
  or silent per review point 2). Reassign affected duties to the next eligible session.
  At every hand-off check live ownership. Before resuming verify authority, revision,
  decisions, holds, proof and next step from branch, PR and any lease. Hold only uncovered steps.
- Reason: past use proves neither access nor fitness. Held by nothing yet.

**No session reviews its own work:** the session that reviews a change is never the session that wrote it. It does not
mean a second tool is needed: a fresh session of the same tool serves. Reason: a reviewer that wrote the change reads
its own intent instead of the diff. Held by nothing yet: builder and reviewer post under one login (#187).

**The rules name tiers, never a model**. Assign by duty and risk.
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

Match ordinary work by duty. Compare proven quality, reliability, time and effective
subscription use. Count quota multipliers, parallel attempts, supervision, coordination,
retries, review and rework even after checks pass. Weigh displaced work like orchestration
only one launcher can sustain. As data allows, price fresh input, cache use and output
at applicable rates per equally good result. Separate estimates from actual usage.
Quota alone changes no quality or efficiency bar and warrants no downgrade.
Weigh more effort on cheaper models before escalation. Justify routine extra cost
with proportionate evidence of benefit.

Reassess on material capability, result, model, mode, effort, price or limit changes.
PRs and comparisons keep tool and exact IDs. Separate requested, inherited and verified
settings (else unknown). Reuse evidence. Vary provider, model, effort, specialist mode or
observations singly if possible. Compare quality even without costs. Check errors
different perspectives catch or share.
Reason: defaults age. Price, recency and rank prove no advantage.
Held in part by `scripts/general.mjs`, `scripts/tools-offer.mjs`
and `tests/tools-offer-test.mjs`.

**Planning design** is asked at most once per task (its PR says when it was), when it needs a new or better plan.

**Escalation:** what has beaten a builder twice may go to a fresh solver; the builder applies and checks the answer.
