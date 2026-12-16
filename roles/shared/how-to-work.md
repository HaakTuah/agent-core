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
- **A need is stated in numbers where there is one:** whoever writes a task for a feature whose users will feel its
  speed, size or memory writes that need as a number. It does not mean a number made up where users feel none.
  Reason: a need nobody wrote down never shows a miss.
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
- **One fact, one place:** in code, data, tests, docs and rules. Keep one source even for
  context and quotes. Move to a better home and update links in one PR. Nothing changes it.
  Reason: copies diverge. Held in part by copy checks.
- **No description left untrue:** a change updates, in the same PR, every place that describes
  what it changes (the *descriptions*). Dated records stay as they were.
- **Keep it lean.** Improve examples as you go. Seek reuse first (`tasks/code-shape.md`).
  Each PR drops what it replaces, comments out or leaves unused.
  Reason: agents copy. No holder yet.
- **Split by meaning, from the start:** each file holds one thing people look up on its own, as
  small as that thing is; new work goes into its own file.
  - A split goes in its own PR, behaviour proven unchanged; a file past the *size marks*' split mark asks, before it is
    changed, how a split lets someone read less (`tasks/cleaning.md`).
- **Principles over rules:** where a rule's letter would defeat its purpose, follow the purpose, say
  so under "Readings taken", and flag the rule to be fixed.
  - Never for the floor, nor for a rule the project's `AGENTS.md` marks as a safety rule.
- **A project's own rules add to the core's:** one that replaces a module's yields unless its
  manifest lists it under "Differences", on its owner's word; never against who reviews or merges, or the
  review guidelines, which hold it to the core's test for a rule.
- **The smallest setup that tests the rule:** each test sets up only what it needs; what the tests
  cost and when they run: `tasks/tests.md`.
- **Rule files state rules,** briefly, with at most a pointer to the archive; a new rule replaces text rather than
  adding to it.
