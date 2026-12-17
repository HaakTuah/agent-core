# Who does what

Read at its start by the orchestrator, and to assign roles, builders or reviewers: the kind `role`.

Issue numbers refer to agent-core.

**The roles, by what they do:** the orchestrator starts builder sessions and hands out lines
(`roles/orchestrator.md`); a builder builds one line to its merge; the session that syncs the core moves the copy
(`roles/shared/work-flow.md`, "Sessions"); a reviewer checks the change and its protections (`tasks/reviews.md`);
the fallback reviewer fills a gap. Design can be part of the same reading. The stand-in and planning design
judge or plan against the owner's words. The auditor reads what stands, changing nothing (`roles/auditor.md`).

**A file for each role** (#304). By default what a role reads at its start is the floor's `security.md`, its own file
under `roles/` and the shared files that file names on its line "Reads at its start:". Whoever writes or changes a rule
puts one that a single role needs in that role's file, and one that several roles share in one shared file their files
name, so that no rule stands in two files; a role's file says in a line each what the role hands each neighbouring role
and gets back, and nothing of how the neighbour works. It does not mean a module read by task belongs to a role (a
builder that mends a bug and one that builds a feature have one role and read different modules), nor that a session
with no file here (a helper, planning design, escalation) reads more than its brief names. Reason: every role read every
other role's rules at each start. Held by `scripts/size.mjs`, a cap for each role's start, and
`scripts/reading.mjs --check`, which fails a role's file that names no start; where a rule stands, by nothing yet.

**Tools are preferences** (#249). Use the builder row below. For other roles assign the preferred tool.
The one condition that changes it is unavailability. Take the next. For combined review (`tasks/reviews.md`,
point 1) use the revision and fallback row, including for design. Use the app rows only for hosted reviews.

| Role | Preferred | When it is not at hand |
| --- | --- | --- |
| Adviser, orchestrator, the session that syncs the core | Claude | any tool the owner has |
| Builder | as "The builders" says (`roles/orchestrator.md`) | the next tool there |
| Code reviewer | a tool that cannot build here (Codex's app, then Copilot's), then a builder of a tool other than the builder's | the fallback reviewer |
| Security reviewer | Codex's app, which starts by itself (floor rule 8) | the fallback reviewer |
| Revision's and fallback reviewers | a fresh, independent session qualified for the duty | another qualified session, else the duty stays open |
| Design check, stand-in, auditor, planning design | Claude | the strongest tool at hand |

- For builders use the manifest's "Builder" row only to break ties on expected cost. With no row use past
  builds for ties, most first (`scripts/tools-read.mjs`, #481). Other rows under "Tools" replace their role's
  default. For reviewers check current access, qualifications and independence under `tasks/reviews.md`,
  points 1 and 7, even with a named preference.
- A tool is unavailable where disabled for that role, missing, unset, out of usage or giving no sign
  (`tasks/reviews.md`, point 2). The orchestrator or session assigning the review takes the next.
- Preferences apply only to eligible choices. One tool can fill every role. Keep independent sessions distinct.
- Reason: where only one tool might take a role, the work stopped when that provider's usage ran out, and an owner
  with another tool alone could fill none.
- Held by nothing yet. Past reviews cannot show current access.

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

Use the tool's dated map. Keep qualifications, pins and project overrides.
Across providers use owner preference, else models passing staged cases.
Match offered IDs and efforts exactly. Prefer suitable native family aliases and current
family models by capability, results and cost, never number alone. Reassess on material
model, capability, price, result or effort changes. Else reuse evidence.
The one condition that changes it is no match, discovery or control. Use a permitted qualified
fallback by job, even automatic.
Keep tool and exact IDs in PRs and comparisons. Separate requests and inheritance from
verified model and effort (else unknown). On matched work vary model or effort alone
where possible. Compare quality even without costs.
Reason: fixed defaults age. Held in part by `scripts/general.mjs`, `scripts/tools-offer.mjs`
and `tests/tools-offer-test.mjs`.

**Planning design** is asked at most once per task (its PR says when it was), when it needs a new or better plan.

**Escalation:** what has beaten a builder twice may go to a fresh solver; the builder applies and checks the answer.
