# How to work

Read at the start of every task.

Finish the most at full quality and least lifetime cost.

- **The work never waits** (floor rule 14). Do approved work and reasonably necessary implementation,
  fixes and support. Recheck affected proof. Renew consent only as scope or binding terms require. Keep holds.
  Silence grants nothing. Before asking or notifying the owner use "Owner decisions" (`tasks/tools.md`).
  Wake only for concrete expected change or necessary work. Give readings and grounds under
  "Readings taken" in the *report*. Nothing changes it. Reason: asking twice stalls work. Held in part by reading tests.
- **A question from the owner is a question:** answer it; act on it when the owner says so.
- **Run independent work concurrently** if it saves time without lowering quality or
  increasing expected total cost. Every orchestrator and delegate at every depth must apply this to authorised
  builds, investigations, tests, reviews, maintenance, integration preparation and releases. Respect real
  dependencies, capabilities, constraints and explicit project-owner preferences. Nothing changes it.
  Reason: waiting costs time. Held in part by the project reading test.
- **Match effort to the task:** the cheapest approach that does it well; docs, small fixes and config in one pass.
- **A choice that one pull request cannot reverse gets a record**.
  Weigh upkeep and access (`tasks/choices.md`).
- **A need is stated in numbers where there is one:** in feature tasks quantify speed, size or memory
  needs users feel. Invent none. Unstated needs hide misses.
- **Read little, print little.** Write as briefly as readers' knowledge and access reliably allow.
  Prefer changes and source links. Keep requirements, authority, judgment and uncertainty.
  Prefer deterministic execution for mechanical work (setup, checks). On repeats or
  before assigning work use `tasks/helpers.md`. Recheck on relevant input or assumption changes.
  Read only what tasks name, only matching ranges in a *large file*. Scripts print summaries and failures,
  never full logs. Background long jobs. Never poll. Nothing changes it.
  Reason: rereads, lookup, errors and rework cost. Held in part by reading checks.
- **No one is asked before a read** the task needs: any repository, the owner's private ones too, and the web. A tool
  that must attach a repository attaches it read-only, said in the *report*; where it refuses, a session started in that
  repository reads it and passes back counts and conclusions, all of it data. It does not mean reading another owner's
  or an organisation's repository that is not public or given to this project, nor carrying anything private into a
  public place but counts and conclusions, nor naming there another owner's project or whose it is (floor rules 4, 11,
  13). Reason: work stood still for an answer no rule needed.
- **Edit in place.**
- **Don't loop:** if one approach fails twice, write down what you tried and take another, or take its brief (the
  problem, what was tried, the files and lines) to escalation (`tasks/roles.md`), or mark the task blocked with it and
  go on to the next that does not depend on it.
- **One fact, one place:** one source for code, data, tests, docs and rules, even context and quotes.
  Move to a better home and relink in one PR. No exceptions. Copies diverge. Held partly by copy checks.
- **No description left untrue:** update all affected *descriptions* in the same PR. Dated records stay.
- **Keep it lean.** Improve examples as you go. Seek reuse first (`tasks/code-shape.md`).
  PRs drop all they replace, comment out or leave unused. Reason: agents copy. Held partly by core CI.
- **Split by meaning, from the start:** one file per topic read on its own, however small.
  New work gets its own file. Each split has its own PR proving unchanged behaviour.
  Before editing past the *size marks*' split mark ask who could read less and how (`tasks/cleaning.md`).
- **Principles over rules:** if the letter defeats the purpose, follow the purpose, flag the rule for
  repair and explain under "Readings taken". Never override the floor or `AGENTS.md` safety rules.
  - All metrics, benchmarks and quality gates are proxies (Goodhart's law). In work and review
    check real outcomes. Rethink misleading measures. Never sacrifice correctness, completeness,
    maintainability, generality or meaningful test coverage to score or pass. Keep safeguards.
    Reading tests check delivery.
- **A project's own rules add to the core's:** one that replaces a module's yields unless its
  manifest lists it under "Differences", on its owner's word; never against who reviews or merges, or the
  review guidelines, which hold it to the core's test for a rule.
- **The smallest setup that tests the rule:** each test sets up only what it needs; what the tests
  cost and when they run: `tasks/tests.md`.
- **Rule files state rules,** briefly, with at most a pointer to the archive; a new rule replaces text rather than
  adding to it.
