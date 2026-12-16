# One brief, two tools, 12 December 2026

Keep the job and its proof the same when the model changes. In the [review audit](2026-12-12-what-a-second-review-added.md),
four newly Codex-built PRs had 14 posted verdicts and no cost lines. That leaves the price of an independent
reading unknown. This proposal for #2649 checks how to assign the work on paper at `d82c60a3`. It starts no
session, changes no rule or setting and makes no claim that the models do equally well.

## What the job needs

The session handing out the work first reads the floor, the project's choices, the task and the files involved.
It names the role, what the reader or builder must be able to do, the evidence to return and where to stop.
These are the defaults in [the tiers](../tasks/roles.md) applied to five kinds of work. Research here describes
what a searcher, helper or auditor does. It gives none of them a new power.

| Work | What the session must show | Tier and effort |
| --- | --- | --- |
| Orchestration | Respect the lease and stop switch, tell a free line from one on hold, start its builder and keep the hand-off current | Strongest at high |
| Implementation | Build only what the brief asks, show the change works, run the checks and mend failures | Middle at high for routine lanes. Strongest at high for the main lane and hard work |
| Research | Find a source and its date, compare sources, or judge what they establish. Mark gaps | Light at low for search. Middle at medium for a helper comparing facts, high for hard work. Strongest at high for design judgement or an audit |
| Design | Trace each condition to the owner's decision and test its effect on existing and new projects | Strongest at high for design readings and checks. Scarce top at high for planning design where taken |
| Review | Read the change independently against the requirements and the floor. Tie each finding to the revision and give separate code and security verdicts | Strongest at high for the revision's and fallback reviewers, subject to the existing trial |

Scarce top also covers the last step of escalation and work the owner assigns it by name. The first step of
escalation takes strongest at high. The core takes no planning design.

## How the tool supplies the model

Keep the owner's assignments and pace, the project's tool preferences and their existing fallbacks.
Use [the orchestrator's order for builders](../roles/orchestrator.md), including the reserve for its own work.
For a tool offering several providers, the owner's preference comes first, then the staged evidence.
Whoever starts the session then looks up the job in the selected tool's dated map for the way it will run.

| Tier | Claude Code today | Standalone Codex, candidates only |
| --- | --- | --- |
| Light | Haiku at low | Luna at low |
| Middle | Sonnet at medium or high | Sol at medium or high |
| Strongest | Opus at high | Astra at high |
| Scarce top | Fable at high, subject to Claude's limits | No assignment proposed |

[Claude's part](../tools/claude.md) dates its map to 18 November 2026. Its exceptions for helpers, test work,
the adviser and escalation still apply, including Fable's fallback to Opus at high. [Codex's part](../tools/codex.md)
has no such map. The session model picker listed the three candidate families with those efforts on 12 December
2026. It described Luna for easier tasks, Sol for everyday coding and Astra as the most capable. The list
proves neither availability in a standalone session nor what actually ran. The plug-in's
plan controls its model and caps effort at high. The hosted reviews supply neither choice to the requester.

### One brief, read both ways

> You built none of this. Audit the claim that the core gives each tool a dated model map. At `d82c60a3`,
> compare the map row of `core-changes/tools.md` with the five tool parts its headings name. For each return
> present, absent or unreadable. Cite the row and each map found, then stop. Change and post nothing.
> A misplaced claim could give a starter a model from another tool.

A fresh auditor needs read access and judgement, strongest at high under [the auditor's rules](../roles/auditor.md).
With Claude Code the request would be Opus at high. With standalone Codex under the proposed map it would be
Astra at high. Both answers would have to explain the same evidence. Line 60 of `core-changes/tools.md` lists
one map, in `tools/claude.md` lines 5–7, and four “not yet” entries. Neither lookup supplies a verdict or a cost.

Three cases distinguish a missing choice from a missing result.

- With no map or a family gone, the starter still picks by the job or uses the tool's automatic choice as
  `tasks/roles.md` allows. Record what was chosen. Never borrow another tool's map.
- If a way cannot provide a required capability, such as a fresh reader, follow the existing fallback for that
  job. If none can serve, the requirement remains open. An unsupported effort cannot count as a matched trial.
  A refusal ends that action. Independent work continues.
- An inherited effort, a family without evidence of the serving model or an absent cost line leaves the
  corresponding value unknown. Even a request for high with a complete token count cannot show the value of
  high if the effort used is unknown.

## What stays in force

Keep the named assignments in `QUEUE.md` and [the core's trials](../AGENTS.md). In particular #2463 keeps
its alternating Claude builders and its eligible revision reviewers on Sonnet at high for odd PRs and Opus
at high for even ones. Its test work changes both model and effort. It cannot isolate either. The design check
and reviews of rules or what runs with power stay outside that comparison. Keep #2043's score trial separate.

Keep [the review order](../tasks/reviews.md), waits, carry-forward, checks on fixes and proven exemptions.
Keep both hosted reviews and the fresh revision reviewer who wrote none of the change. A fresh session of the
same tool can serve where allowed. Two verdicts from one reader still mean one reader. Preserve design and
leanness checks where due, floor rule 3's two security readings where required, all checks, approvals and release
conditions. A trial answer counts towards none of them.

## How to test the proposal

1. Before adding a map, check the active tool at setup and through any correction of a staged result.
   `scripts/staged/adviser-starts.mjs` currently searches all the parts together. Test that a model found only
   in another part fails. Check actual launch support separately under #907. Date each tool's own map from
   its documentation. Leave model generations out of shared rules.
2. Keep the existing attribution lines. In the private record link each task, revision, role and attempt to
   its session, helpers and resumptions. Keep tool, way, map date, provider, model and effort requested apart
   from what was observed. Count each use once, including fixes and repeated checks. Report input, cache reads,
   cache writes and output in each provider's own units. Price only complete counts on the same dated basis
   within one provider. Partial or unpriced use cannot show a saving.
3. Observe 30 consecutive eligible Codex-built merges here. Keep first-parent order from registration, with
   builder evidence and reasons for each exclusion. Separate mixed and unknown builders. Match
   findings by cause, revision and disposition, counting a shared fix once. Report coverage and unique fixes
   by role after 30 days of follow-up per merge. Count approvals, owner interventions, repeated work and waits
   beyond other gates. Check existing authorizations, scheduling and the selector timeout on #2645 without
   changing permissions or losing coverage.
4. Only then, in #1052's order and within the existing limits, try the audit's blind comparison on at most
   20 routine changes outside what runs with power, including known misses. Freeze inputs and expected findings.
   Compare middle with strongest at high for an extra code reading, holding provider, tool, brief and revision
   fixed. Verify the model and effort used in each arm. Have a separate reader judge disagreements.
   Register an effort comparison at fixed model separately, and each other role separately. Stop on a missed
   blocker or harm. Require no missed correction, no extra rework and lower measured total use and cost per
   change that holds. Sparse evidence or unknown usage or effort leaves today's choices in place.
