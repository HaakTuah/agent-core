# Hooks, checks and reports

For the part each check plays, see [what each check leaves out](../README.md#what-a-projects-checks-leave-out-for-the-cores-copy).

## Local hooks and checks on the project

- **The hooks:** `work-saved.sh` as its work-saved hook, `helper-call.mjs` as its hook on the Agent tool (it
  refuses a call that names no model or no effort, until the call is made again with the same prompt, and the
  effort max on every call but a fork's; a helper of a type the project defines, a file `.claude/agents/<name>.md`
  holding its model and effort, goes on without the two, and so does a helper of a plug-in's own type), and
  `merge-report.mjs` as a second Stop hook (it refuses once the end of a builder's turn where its record shows its
  pull request on auto-merge and no check-in set since: `roles/builder.md`, "A builder reports its merge when it
  happens"), and before a shell command, for `tasks/reviews.md`, point 5, "Cleared reviews end the edits". And `tool-hooks.mjs` in Claude Code's, Codex's and Kiro's hook files, before an edit,
  before a commit and at a stop (`tasks/tools.md`, #1115), and in Claude Code's also before a message to another
  session (#2323) and before a builder sets a check-in (#2324), the personal terms read from the owner's own file outside
  every repository (`~/.config/agent-core/personal-terms`, one a line, as the secret `PERSONAL_TERMS` holds them).
- **The copies and licence checks:** `copies.mjs` and `licences.mjs` as its copies and licence checks with configs
  of its own (the *copies check*; the licence check's with its audit of what no lockfile holds, which
  `licence-scan.mjs` holds whole, every action, fetched package, asset and copied-in code it uses, and each entry
  that ships with its notice, and the audit entry for each model's weights it ships or fetches
  (`licence-models.mjs`: floor rules 7 and 10); beside it `exact-versions.mjs`, which reads the same config's lockfiles and fails a
  dependency that is not, letter for letter, the one version its lockfile installs: floor rule 7; `lookup.mjs`,
  which asks npm's registry of each package new to the lockfiles (and PyPI of each new to a requirements file the
  config names under "pypi"), as floor topic 15's "A new one is looked up in
  its registry" says, and fails a lock entry a pull request brings from anywhere but npm's registry or with no
  integrity value: floor rule 7; the licence check also holds each `.npmrc` of "ignoreScriptsIn" to the week's wait
  (`min-release-age=7`), and a program a file downloads by address to a version and a checksum (a package of the
  machine's distribution that the file installs, of kind "distribution", asked no version), failing only what
  a pull request adds and reporting what its base held: floor rule 7; and
  `agent-tools.mjs`, which fails a plug-in, tool server, skill or hook the project configures for its agents, in
  Claude Code's, Kiro's, Codex's, Copilot's or Antigravity's files, whatever their letter case or git stores at them, that the config's
  "agentTools" does not list, with its publisher and version, a plug-in or tool server at the version its
  configuration pins where it pins one: floor topic 15; and a hook, or a command a tool runs by itself from its
  settings or a skill's, subagent's or command's frontmatter, or a Codex model provider, not in the starter kit's form, which alone shows it runs its copy on `main`, or a variable a tool's settings set but those it keeps, any other of
  which may change how the programs a hook runs start: floor rule 3). A package or
  an audit entry off its list that the owner wants anyway is named in the config's "accepted" with the owner's
  words (`licence-yes.mjs`; floor rule 10), and passes only as it was accepted: that version, that licence, a
  tool or what ships.
- **Rust copies.** With the starter's absent or empty `code` list and its rule-file selection,
  the copies check reads tracked `.rs` files outside the core, including tests.
  The starter counts a linked source once and only if its target is in that selection.
  It compares text in windows of eight significant lines and at least 240 characters.
  A new exact copy fails. A match after replacing names and numbers is for review.
  This needs no compiler and makes no claim about Rust syntax or macro expansion.
  A project's own selection still decides which files to read. Include Rust paths
  when widening `code` for a mixed project. Name test paths under `tests` too to
  distinguish product code copied into tests. The separate repeated-pin check
  already covers eligible tracked Rust sources and leaves those tests out.
  Its regular-expression checks apply only to JavaScript and TypeScript.
  Run `node core/scripts/copies.mjs checks/copies.json` with the project's config
  to see the path counts and examples of untracked, unselected or unread paths.
  After a sync, use `--rust` if requested to record pre-existing copies in
  the baseline. The pull request checks those counts against its base.
  Adopt the starter's counts before switching to an explicit selection. If you
  widen the selection during adoption, only copies entirely in Rust that the
  starter already held can be added. Resolve any Git warnings or invalid UTF-8
  names before listing them.
- **With the copies check,** `manifest-reads.mjs`, the manifest check, which reports and never fails, `pointers.mjs`
  and `reading-size.mjs`, the pointer check and the reading-size check, the first reading Markdown's own links in the
  rule files, and the heading each names, with lychee, a maintained tool the job fetches at its pin in its set-up
  (`lychee.sh`; `links.mjs`), a finding the base held noted (#582),
  the second with marks of its own (the *size marks*), whose total counts the project's own files alone (the core's
  copy is held to the core's own cap), and `workflows.mjs`, which needs no config and fails a workflow that names
  `pull_request_target` (floor rule 2) or calls one of the core's checks that a draft skips while its trigger leaves
  out `ready_for_review`, and what zizmor and actionlint find in a workflow or an action, a key given twice in one
  mapping, which GitHub refuses, among it, and ShellCheck's errors in a step's script, which actionlint runs: the tools the job fetches at their pins in its set-up
  (`workflow-tools.sh`; ShellCheck for the systems with a pin), with the core's policy as their configs (`zizmor.yml`, `actionlint.yml`), a finding the
  base held noted (#580).
- **The shape check,** in the same job: `shape.mjs`, with a config of the project's own (the *shape check*: its
  systems, its marks and its suites' time marks) and a baseline of what stood before it, which only shrinks
  (`tasks/code-shape.md`, which says too how the check holds a project before its config is written). From its
  baseline `dose.mjs` reads the state the codebase is in, and the scheduled look keeps the cleaning and the audits
  that state makes due (`tasks/cleaning.md`).
  The check and sync report missing Rust coverage even in a mixed project.
  They count Git paths ending in `.rs` or named `Cargo.toml` or `Cargo.lock` outside the core copy,
  including paths outside the config. Review Rust functions and boundaries separately.
- **The screen checks,** where a project with a screen turns one on: `screens.mjs`, run by the project's own
  workflow after its own tool, which holds what that tool found against a baseline in the shape check's form, which
  only shrinks (the *screen checks*; `kinds/screens.md`, "What holds it"). The core runs it nowhere by itself.

## Data map

Optional. First review what the product already does (`tasks/users-data.md`). Keep the project's
docs/users-data.md as the baseline. For example, put these declarations and their needs at the
very start of the file, keeping the project's prose about data, destinations and retention below.

```md
---
{
  "addresses": {"role:catalogue": "fetch listings"},
  "keys": {"theme": "remember the chosen colours"},
  "files": {"cache/items": "show listings offline"}
}
---
```

In an existing unprivileged test, give the project's observer a fresh run ID, for example
`node -p "crypto.randomUUID()"`. Use synthetic fixtures. Have it write a new, ignored local
report like this, replacing the example ID. Write `complete` as true only after a successful
capture of every contact and device write in that run. Use empty lists for observed absence.
If any category went unobserved, leave the run incomplete.

```json
{"run":"test-37","complete":true,"addresses":["role:catalogue"],"keys":["theme"],"files":["cache/items"]}
```

On success run `node core/scripts/data-map.mjs observed.json test-37` from the project root,
passing the fresh ID given to the observer. Reusing an ID can admit stale results.
Discard the report afterwards. Missing inputs,
an incomplete capture, a different ID or any unlisted name fails. Positions start at zero.
Matching is exact within each category. A match proves nothing about unexercised behaviour,
the observer's accuracy, consent or what data was sent.

Use public addresses and distinct roles for private hosts. Keep the same spelling across runs. Give any sensitive or
unsupported name a distinct safe alias before writing either file. Never include user data,
values, credentials, queries or personal paths. Names use ASCII letters, digits, underscores,
dots and hyphens, with colons and slashes allowed after the first character. Avoid drive prefixes
and parent segments. Each file is UTF-8 up to 1 MiB. Use at most 256 characters per name
and 512 per plain-text need.

For personal data the product keeps, [test deletion](data-deletion.md) in the same run.

## Speed budget

Off until the project chooses a fixed run. Use the existing build or test harness.
In the manifest's *speed budget* row, point to `checks/speed.json` and give the command,
the device classes and why these workloads reflect what users wait for. For a quick run on
a steady runner, add that command to an existing unprivileged check. For a long run or an
unsteady runner follow "A long measurement runs outside the session" in `tasks/tests.md`.

For example, if the initial download includes the whole compressed catalogue, count its bytes.
After building and testing the production bundle, a project's `measure.mjs` could read it like this.

```js
import { statSync } from "node:fs";
const size = statSync("dist/catalog.json.gz").size;
if (!size) throw new Error("empty catalogue");
console.log(JSON.stringify({
  download: { kind: "count", machine: process.platform + "-" + process.arch,
    conditions: "release gzip", work: "first visit full catalog v2", unit: "bytes", samples: [size] }
}));
```

Collect once on the PR base and commit that JSON as `checks/speed.json`. On each change,
use the actual PR base in the checkout and a fresh report. In Bash, for example,

```bash
node measure.mjs > speed-run.json &&
  SPEED_BASE=origin/main node core/scripts/speed-budget.mjs < speed-run.json
```

Check the build still delivers the same content. Bytes say little about rendering time.
For variable costs use `"kind": "measure"`. For example, the same report could include a
separate entry measured with a timer around rendering the full catalogue. This example
shows **budget** values. The harness sends the same fields with the new samples and
without `noise`, `target`, `mode` or `grown`.

```json
{
  "render": {
    "kind": "measure", "machine": "phone class A", "conditions": "release warm cache",
    "work": "render full catalog v2", "unit": "ms", "samples": [95, 102, 98, 100, 97],
    "noise": 4, "target": 100
  }
}
```

- Express costs where lower is better. The target defaults to the baseline high.
  The target is for reporting. An existing miss alone never fails. Use stable integer
  counts only where they track a real cost. Otherwise repeat the same work on the
  same device class under the same conditions. Calibrate the number of repeats and
  additional noise in the same units with unchanged builds and known slowdowns.
  Two samples are the minimum for a range. There is no universal sufficient count.
- The check compares all observations. A regression needs the new minimum to exceed
  the old maximum plus noise. The reverse indicates a lower cost. Decimal differences
  within floating-point rounding error stay uncertain. Stable counts compare exactly.
  Overlap or a varying count is uncertain. Investigate separately before drawing conclusions. The checker
  compares labels and samples. Review the harness, actual conditions, costs shifted
  elsewhere and unchanged behaviour. Never trim the work or the tests for a better number.
- New costs and entries without a mode report only. Set `"mode": "binds"` per cost
  only after establishing reliability and that a session can mend a regression.
  Incomplete, invalid and mismatched inputs fail as setup errors. Include every cost
  and at least the baseline number of samples. For limits see
  the core's `SECURITY.inputs.md`.
- To lower a baseline commit the new samples after confirming the gain. Keep the same
  definitions and coverage. For an unavoidable increase, record a fresh short reason
  under that entry's `grown`, with the amount and reason in the PR and independent
  confirmation that no other way was found (`tasks/code-shape.md`, "Never worse").

## Tests and their cost

- **Test strength** (`tasks/test-strength.md`). In the test job, set `STRENGTH_BASE` to the pull request's
  base. `strength.mjs` runs the manifest's *mutation tool* on changed lines and reports how many
  faults the tests caught. After a whole run at audit writes the baseline beside the shape check's,
  an unlisted survivor fails. With no tool, the check says it read no report and measured nothing.
  A project tool can supply the format in `strength-report.mjs`. Only files under "code"
  outside "tests" in the shape config can supply changed lines.
  - `stryker.mjs` runs Stryker from the project's lock (here, in `tests/mutation/`) for JavaScript
    and TypeScript. Use `--runner vitest` for Vitest. Only tests run by Node support the audit's
    `--every` option, which names each test that caught a fault on a completed run.
  - The core lists no Rust mutation tool. Paths alone cannot identify inline or documentation
    tests. Sync reports the Rust gap even when the core's Stryker command covers other code.
- **What the tests cost** (`tasks/tests.md`, `tasks/test-runs.md`, `tasks/test-writing.md`): `select.mjs`, a step of the same job before the tests, with
  `SELECT_BASE` set to the pull request's base, selects the tests the change can reach and always includes the
  project's proof. Pull requests, including reruns without a base, need a complete checkout. A tracked path
  missing or marked `skip-worktree` fails the step even if the config cannot be read. On a complete checkout
  the whole suite runs when reach is unknown, there are too many files to read in time or no base is given.
  With Rust paths present or removed, the selector asks for the whole suite even on a change
  in another language. The project's runner still needs to run unit, integration and documentation
  tests. The selector cannot tell which ran. The starter creates no project test job.
  In a trusted, isolated test job with dependencies already available, a suite named
  `native` can use `node core/scripts/shape.mjs checks/shape.json --suite native -- cargo test --workspace --frozen --no-fail-fast`.
  Keep any additional project suites, features and platforms. Cargo can run arbitrary build and test code.
  The timer reports the request and exit status. `--all-targets` leaves out documentation,
  `--no-run` only compiles and a filter can select nothing.
  At audit, `test-record.mjs --repo <owner>/<name> --workflow <file>.yml` reports
  host step outcomes for identifiable direct Cargo test commands at the project root.
  The audit warns of unobserved scope for a direct request outside the recognised root
  or with a comma-separated feature list, even when inline tests fall outside the test globs.
  When different commands share a step name or an expression could produce the
  same name, the audit leaves both the file and Cargo outcomes unattributed.
  It compares only the literal ends of expression labels and can omit valid results.
  Use distinct literal names.
  Shell scripts and other unsupported syntax can escape detection.
  Repeated run IDs, conflicting job details or unreadable step names can leave the
  sample incomplete. An incomplete listing cannot establish that steps are missing.
  A job that contradicts its run cannot supply a success or resolve a failure on retry.
  If the run omits its revision and the jobs disagree, the audit keeps failures
  and withholds successes for that run.
  Check the current workflow, expected targets and named cases against each revision
  and job attempt. Review log hints for empty,
  ignored, filtered and failed cases and explicit `not run:` lines. Any test can print
  a summary or a non-run marker. No Cargo command
  or log adds a pass to the file table. Check each expected target separately,
  including when a step or summary is missing.
  The selector also runs `test-first.mjs` to
  try the pull request's new and changed tests on its base (`tasks/tests.md`,
  "A test is seen to fail first"). At the audit, `test-record.mjs` reads each test's
  time, failures and sole catches where known. Compare cases even within a file.
  Opening claims and outside references are leads for review. Each month the state report gives what a push waits on (`wait.mjs`)
  beside its mark, and the minutes GitHub bills a
  pull request, the median of the last 30 merged, each job rounded up, which the core's report carries for each
  project it reads. The shape check counts the tests that open a screen, reach a real clock or start another process,
  and those that may not run, and the record the share of the tests' time each takes and each test's cases passed,
  failed and not run; it measures each suite against its time mark, a warning
  past it and never a failure, holds the marks and a push's never worse, and reads the selection's lists from its
  config.

## Pull requests and outcomes

- **The description check:** `pr-description.mjs`, which fails a pull request, once it is no draft, whose
  description lacks one of the headings `tasks/reviews.md` names (or those the project gives it), the line that says
  what it waits on, or, on its line `Read for it:`, a file its changed paths call for (`reading.mjs`), or the cost
  line, or in its place "No cost line: the script printed none.", or, where it asks the part "What holds it", a
  line there "Number:" in its form, or, where it adds a line under the manifest's "Differences", the line "Reasons
  read:", or whose description names a "core archive N" the copy's archive does not hold or leaves a placeholder in (`TBD`,
  `TODO`, `XXX`, `FIXME`, "to be added"; `pr-head.mjs`, #1136); the lines only of a pull request opened since the
  project's copy held them. The original cost line is recognised by its opening (#750).
  Where the project takes `keeps-working.md`, a speed change needs a Markdown table of paired numbers (#1840).
  The check recognises a `speed` label or that kind in backticks under the issue's "What to read". It reads
  the issues the description closes, names with "Part of" or "Step k of", or opens by assigning with
  "From a builder session, on #n". For example, for the same page on the same device:

  | Work | Median before | Median after |
  | --- | ---: | ---: |
  | First paint | 1.4 s | 1.1 s |

  Pair the same work and metric. The numbers can also share a column with Before and After in the row
  labels or in a separate run column in either order. Keep the work and input labels the same across those
  rows. For example, Input size (bytes) describes the work. Run ID and Commit can differ between runs.
  None of those columns supplies the measurement. Base and Head or Old and New work too.
  No particular heading is needed. Use the fixed run where enabled, otherwise describe the common method.
  Review checks the column meanings, units, unchanged behaviour and gain to users after noise and other costs.
  It also checks work known only from a brief or an unreadable issue.
  A launcher snapshot must match the printed line in full and stand alone.
  In the core's own repository, for pull requests opened since the base gained
  `pr-figures.mjs` (#1968), it also compares exact byte counts with the pull request's head. A sentence can open
  with a file's path in backticks and "is N bytes" (the regular file as git stores it) or "under the split mark
  (N bytes of M)", "the reviewer's start is N bytes of M" (any role, cap optional), or "the size marks leave a
  project builder's start N bytes after it". If the head and the merge differ in the files that measure a
  start, it says to check those figures in review and still checks the named files' sizes.
  The check asks for no count. Estimates, dated records and other wording stay with the reviews.
- **Session usage from a launcher.** Run `node core/scripts/session-cost.mjs` for one native
  observation. Without evidence use the usual missing-line mark. Keep inputs private and local
  to that invocation. The core installs nothing and never calls an account or a usage tool.
  - A trusted launcher can set `CODEX_THREAD_ID` and `AGENT_CORE_USAGE` for the command alone.
    Supply the intended thread UUID from the assignment independently of the fresh report.
    The JSON form is `{ source, expectedId, snapshot }`. A conflicting ID, including a simultaneous
    `CLAUDE_CODE_SESSION_ID`, disables pickup. For `codex-thread` use Codex App Server v2
    `thread/tokenUsage/updated` params. Only cumulative `tokenUsage.total` counts. For
    `codex-account` use `snapshot: { threadUsage }` from `account/usage/read`. These groups
    are estimates. Omit summaries, daily buckets, amounts and credentials.
  - For example, a Node launcher with the event's `params` and the assigned `threadId` can
    call the ordinary command from the project root:

    ```js
    import { execFileSync } from "node:child_process";
    const report = { source: "codex-thread", expectedId: threadId, snapshot: params };
    const line = execFileSync(process.execPath, ["core/scripts/session-cost.mjs"], {
      env: { CODEX_THREAD_ID: threadId, AGENT_CORE_USAGE: JSON.stringify(report) },
      encoding: "utf8", stdio: ["ignore", "pipe", "ignore"]
    }).trim();
    ```

  - For a larger report or a file selection pipe the same private JSON form to
    `node core/scripts/session-cost.mjs --usage`. For example, given a selected Claude
    `snapshot` and the requested `sessionId` from the launcher:

    ```js
    const report = { source: "ccusage-claude", expectedId: sessionId, snapshot };
    const line = execFileSync(process.execPath, ["core/scripts/session-cost.mjs", "--usage"], {
      input: JSON.stringify(report), encoding: "utf8", env: {}, stdio: ["pipe", "pipe", "ignore"]
    }).trim();
    ```

    `ccusage-codex` and `ccusage-claude` accept a report the launcher already has from
    ccusage 20.1.3 (`--id`, `--json --offline --no-cost`). Each Codex model must have
    `isFallback: false`. Omit Claude's `entries` to save space. **Selected tokens** describe
    only that file selection. Internal IDs can disagree with filenames, duplicate policies
    differ and retained records can shrink. Defaults can hide missing cache or other counts
    even in a positive subtotal. Neither these nor older ccusage lines establish session
    coverage, replay measurements, effective settings or PR shares.
  - Replace the last line. Never add sources, successive reports or helpers already included.
    Input includes cache and output includes reasoning. Missing measurements remain unknown.
    An invalid report or input over 1 MiB prints nothing. `currentUsage()` in `current-usage.mjs`
    gives native counts and groups locally. Keep reported model and effort separate from requests.
    `observation()` in `usage.mjs` puts file results under `selection` alone. The public line
    omits settings, identifiers and amounts. Historical PR shares and Claude's separate
    `--context` and `--helper` modes still work. A native observation supplies no answer count,
    allocation or price. `core-cost.mjs --cost` calls it “scoped only”.
  - A launcher that owns a fresh Codex CLI invocation can collect its [turn usage from stdout](reference-codex-exec-usage.md).
  - A launcher that already consumes the Claude Agent SDK for TypeScript can collect its
    [cumulative result snapshot](reference-claude-sdk-usage.md) from that same stream.
  - [Daily cost from supplied records](reference-daily-cost.md) compares roles, merges,
    issue activity and review coverage in the core and projects offline.
- **The outcomes:** `outcomes.mjs` and `outcomes-read.mjs`, which the monthly state report leads with: the five
  outcomes the owner named, each by its direct measure or said to have none yet, then what the work cost, read
  through gh from the pull requests, issues and the label `correction` (`roles/shared/inbox.md`, "A correction is
  marked"; `tasks/cleaning.md`), and after them the share of the blind sample approved (`blind-sample.mjs`; [the blind sample](../README.md#what-the-core-is-for)). The look's job runs them with the permissions it has; they add no job.
  Optional examples in the PR description's opening are `Builder: Codex, requested Sol at high.` and
  `Helper: Codex, requested Sol at medium.` An original review post can use `Reviewer: Codex, requested Astra at high.`
  Consecutive `Builder:` and `Helper:` lines at the start can declare multiple settings. The report counts each
  distinct setting once per role per description and shows how many descriptions supplied declarations. It groups
  other model names by effort and shows recorded review activity and linked corrections.
  These records leave actual settings, session and retry counts, and usage unknown. The report uses its existing reads.
