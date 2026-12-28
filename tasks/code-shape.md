# How code is put together

Read when a system is designed, added or named, when code is ported or rewritten, and before a session writes more
than about 50 lines for one job: the kinds `system` and `port`. How what already stands is brought to it:
`tasks/cleaning.md`. What the tests cost, their time marks among it: `tasks/tests.md`; how strong they are, and a test
taken out: `tasks/test-strength.md`. A part whose gaps repeat, and one written anew where an authority says the whole
set: `tasks/bugs.md`.

Issue numbers refer to agent-core.

A **system** is a part of the code that someone can describe in a sentence: what it offers the others. A project names
its systems, and the marks below, in the config of its *shape check* (`core/scripts/shape.mjs`), which runs on every
pull request and says the mend of each thing it fails. Isolated means narrow, declared and checked, not none: systems
work together, so what is complete is that nothing reaches inside another system, and what they share goes through
one declared entrance.

- **Never worse.** By default a pull request that adds a breach of a rule below fails, in every project, and its
  session mends it there. What stood before the check read it is listed in the check's baseline and never fails: a
  listed function keeps its branching and nesting allowances, and a listed import may go. The baseline shrinks freely
  (`--write`): a pull request that only improves on it passes, never one that makes anything worse, the check
  printing what the lowered baseline leaves out, which the next pull request that changes the baseline, or a
  cleaning task, writes whole, since improving pull requests that each rewrote the one baseline
  collided; the cost is that, until it is written, a later change could slip back to the old level unseen. An
  entry joins it in two cases only: the check reads more than it did (a system named, a mark lowered, the first
  baseline), where the base branch held the breach already; or there was no other way, where the baseline gives the
  entry's reason under "grown", the pull request gives it too, and a fresh session says there that it found no other
  way. A mark rises the same way. Nothing changes it. It does not mean that code which stands is rewritten on demand: the baseline is a
  debt, worked down by tasks (`tasks/cleaning.md`), and no project is asked to rewrite. Reason: the rules are there
  for a reason, and one earns from them only where they cannot slip. Held by the shape check, which reads the baseline
  against the pull request's base, and by the reviews for the reason given (`roles/shared/review-guidelines.md`).
- **Only the owner turns the shape check off**. By default the shape check runs on every pull request, on the
  config the manifest's *shape check* row names, else the starter kit's. The one condition that changes it: that row
  says `none` with a reason, on the owner's word, and the pull request's base says so too; the check then passes,
  saying it is off and why, and no step asks for its config or baseline. The trigger is the owner's word that the
  check is to be off: the session it is given to writes the row, and the pull request that writes it is still checked,
  with a warning that it turns the check off; the row keeps naming a config of the project's own path after the reason
  (`none`: <reason>; config `<path>`), and any pull request that drops it fails. It does not mean that a `none` with
  no reason, or a config left out, turns it off, nor that the config's other readers (the selection, the time marks,
  the strength) stop. Reason: a check a project could leave off by writing nothing would hold nothing. Held by the
  shape check, which is off only for a `none` with a reason its base holds too and fails a pull request that drops the
  config's path from the row, and by `core/scripts/read-nothing.mjs`, which names it as reading nothing; that the
  owner's word is behind the row, by none.
- **Each project names its systems, under the same domains.** By default every file of code lies in a system the
  config names, each with its paths, the systems it uses, its entrance and its domain. The domains: the rules; saved
  data; the display; input; the network; storage; code bound to a platform; wrappers of third-party packages; tools;
  tests. A project leaves out what it lacks and adds its own, and a module for one kind of project names that kind's.
  The trigger is code that fits no named system: the builder who adds it names its system in the same pull request.
  It does not mean more systems than someone could describe in a sentence each, a fixed name for the layers inside
  one, or a rewrite to reach them: what then crosses is listed in the baseline. Reason: where most files reach into
  one shared middle, each feature touches the middle, a builder reads widely before it changes anything, and lanes
  cannot run side by side, so the work merges one change after another. Held by the shape check, which, once a project names
  a system, fails a new file of code that lies in none, and says on every run how many old ones do; and by the
  audit's first question.
- **Between systems, absolute for new code:**
  - the rules import nothing outward: not the display, input, the network, storage or a platform, and the clock and
    randomness are passed in to them;
  - dependencies point one way, and there is no cycle, between systems or between files;
  - each system has one entrance, and the others use only that;
  - each piece of data has one owner, and the others get a view they cannot change, or send a command;
  - each third-party package the project ships with is wrapped in one system;
  - a system's tests run without the other systems.

  The trigger is an import, or a call to the clock, that breaks one: the shape check fails it, naming the file, and the
  session mends it as the failure says. It does not mean that a system never reads what another holds: it reads it
  through the other's entrance, where its config declares that it uses that system. Nor does it mean a process or a
  service of its own for each. Reason: a change inside one system then stays inside it. Held by the shape check for
  the imports, the cycles, the entrances, the packages and the rules' own clock; who may change a piece of data, and
  whether a system's tests run alone, no check reads, and the audit's fifth and sixth questions answer.
- **Portable by default.** What a product ships for is its owner's choice. What its code builds and tests on is a
  separate matter: by default code bound to one platform lies in a system of the domain `platform`, and the rest
  builds and tests wherever the project's sessions and checks run. The trigger is an import of something the config
  lists under "platform" from outside that system: the check fails it. The project's builder lists there each package
  or module that binds code so. It does not mean a change to what the product is sold or shipped for. Reason: a
  project bound to one platform from its first day, on a tool's advice, cannot be tested where its sessions work.
  Held by the shape check and the audit's seventh question.
- **One program by default** (#310, point 1). By default a project's systems run in one program. The one condition that
  changes it: a need forces a system into a process or a service of its own: a need in numbers that a trial shows one
  process cannot meet; a part that must keep running when another fails; a different runtime, such as a browser's worker
  or a second language (`tasks/choices.md`, "When a feature may leave the stack"); or a wall for security. The trigger
  is a session about to run a system apart: it writes a choice record first (`tasks/choices.md`), naming that need. It
  does not mean services as a starting point, nor "complete isolation" read as processes that share nothing: the
  boundaries inside are the same either way, so a system moves out later without a rewrite. Reason: almost every success
  with small services began as one program and split only when it had to, and a service costs from its first day. Held
  by the audit's eleventh question (`tasks/cleaning.md`).
- **A boundary that crosses a repository or a process has a contract** (#310, point 2). By default where a system is
  used across a repository (`kinds/repositories.md`) or a process ("One program by default"), its entrance carries a
  version, and a test that both sides run says what each may expect. Nothing changes it. The trigger is a change to that
  entrance: its builder runs the contract's test on both sides, and a change that breaks it raises the version and says
  so in its pull request. It does not mean a version between the systems of one program, whose entrances the shape check
  holds. Reason: a system about to stand in a repository of its own (#285) had nothing that held its two sides together.
  Held in part by `core/scripts/contract-runs.mjs` on a named entrance, version and two sides. Its header shows
  how to check both runs of the same test. Review judges the boundaries, coverage and version changes.
- **Data is checked once, where it enters the program** (#310, point 3). By default data taken from a file, the network,
  a person or a model is checked at the entrance of the system that takes it in, and, where it is untrusted input, as
  floor rule 5 asks (`floor/topics/input.md`), and trusted inside. Nothing changes it. The trigger is code that reads
  such data: its builder puts the check at that entrance, and the systems behind it do not check it again. It does not
  mean that floor rule 5 asks less anywhere, nor that data handed on by another system's entrance is checked a second
  time. Reason: checks spread through the code are missed in one place and repeated in the next, and defensive code an
  agent adds when pushed hides where the data was checked. Held in part by the shape check for direct reads outside a
  named entrance (the calls listed in `core/scripts/shape-input.mjs`, tests excluded). Reviews judge other reads,
  validation and whether it is repeated.
- **The build draws a boundary where it can** (#310, point 10). By default where the stack's build can refuse an import
  (a package or a project of its own that cannot reference the other), a boundary the config declares is drawn there,
  and the shape check is the fallback where the build cannot. Nothing changes it. The trigger is a system named, or a
  boundary declared, in such a stack: its builder draws it in the build in that pull request. It does not mean a project
  split into packages where its build refuses nothing, nor a rewrite to reach it: what crosses stays listed in the
  baseline until it is mended. Reason: a build refuses a forbidden import before any check runs, as one project kept its
  rules from reaching its screen. Held by the build itself, which no check of the core reads, and by the shape check,
  which holds every declared boundary.
- **Adding a thing of a known kind touches one place** (#310, point 8). By default for each kind a product has several
  of (a kind of message, a command, a unit), a new one is added in one place: a new file or a new row, taken up through
  its system's entrance. Nothing changes it. The trigger is the second thing of a kind: its builder makes that place and
  names it in the shape check's config, under its system's entry, as `"kinds": { "<kind>": "<its folder or file>" }`;
  and a pull request that adds a thing of a named kind and edits other systems is a finding its builder files for the
  cleaning lane (`tasks/cleaning.md`). It does not mean such a place made before the second thing of its kind exists
  ("No layer without a second use"), nor that the pull request fails. Reason: two of one project's most branching
  functions were chains over a kind, each new member an edit in every system that branched on it. Held in part by
  `core/scripts/reading.mjs` with `--changed`, which lists the named places touched and other systems changed.
  The review judges whether a thing was added.
- **A task names the systems it opens** (#310, point 9). By default an issue names, on a line `Systems:`, the systems of
  the config it is to change, as it names what is out of scope (`tasks/done-when.md`). Nothing changes it. Whoever files
  it writes the line, and the idea template asks for it. The trigger is a pull request that changes a system its issue
  does not name: its builder says why under "Readings taken". It does not mean a check that fails such a pull request,
  nor the line where the project names one system only. Reason: a task that opens only the systems it names stays apart
  from the lanes beside it. Held in part by `core/scripts/reading.mjs` with `--issue` and `--changed` together.
  It reports changed systems against the line's comma-separated names. The review reads the reason.
- **A function is held to three marks.** Only branching and nesting can block a change. By default
  the limits are 15 branch points and 4 blocks deep. Count each `if`, loop, `case`, `catch`
  and each logical AND, logical OR and conditional choice within a line. For a new breach or
  growth past both the limit and the listed value, the check fails and the builder splits
  the function by what it does.
  The check warns when a changed function exceeds 60 lines. Keep it together if clearer.
  Length alone never requires an edit, explanation or baseline entry. Projects tune the marks
  in the config. Tests are exempt. Nothing changes it.
  Reason: branching complicates decisions, but a useful comment alone can add a line.
  Held by the shape check for the functions it reads.
- **No layer without a second use** (#310, point 4). By default code takes no interface, abstract base or layer of
  indirection with a single implementation, save at a declared boundary: a system's entrance or a boundary with a
  contract, such as one between repositories or processes (#310, point 2). Nothing changes it. The trigger is a second
  real use: its builder writes the interface then, in that pull request. It does not mean refusing an interface a
  framework asks for, nor taking out one that stands outside the cleaning lane. Reason: strict isolation has a known
  failure in interfaces nobody needs, each a file a reader opens to find one implementation. Held by the reviews and
  the audit's thirteenth question (`tasks/cleaning.md`).
- **Calls go one way through a hierarchy, and a generic earns its place** (#310, point 6). By default shared behaviour
  starts as a plain function, or a part handed in; a class inherits only where the framework asks for it or the thing
  truly is a kind of the other, and the chain stays short. Inside a hierarchy the base runs the steps and calls the
  hooks a child fills in: a child does not extend a method and call the base, which calls further up or sideways. A
  generic is written at its second real use, where the same code truly serves several types; a reader sees at the place
  of use what it does, and the line that declares it says why it is generic. Nothing changes it. The trigger is a pull
  request that adds a subclass, an override or a generic: its builder writes it so. It does not mean a ban on
  inheritance or generics, nor a fixed depth: a framework's own base classes are used as the framework means them.
  Reason: a behaviour spread over a chain of classes is read in several files, so a session that reads little misses
  part of it and a person auditing the code cannot follow it. Held by the reviews and the audit's thirteenth question; a
  count of the depth of inheritance and of overrides that call their base, with a baseline that may not get worse, by
  nothing yet (#1852).
- **Code is written for a person to read** (#310, point 7). By default someone who knows the language and not the
  project can follow a file without the session that wrote it: a name says what a thing is for, a comment gives the
  reason where the code cannot, and nothing is clever where plain will do. Nothing changes it: where what suits an agent
  and what suits a person differ, the person's reading wins. The trigger is code a session writes: it writes it so. It
  does not mean a rule on names' length or comments' number, nor a rewrite of code that stands outside the cleaning
  lane. Reason: each session meets the project as a newcomer does, and the owner must be able to audit the code and take
  it over. Held by the reviews and the audit's twelfth question (`tasks/cleaning.md`).
- **A job a maintained package does is done by it** (#486, #534). For new and existing work,
  use suitable platform facilities first (including test runners and argument readers), even
  for small jobs. Reuse helpers, standards and maintained tools or packages. Keep project policy
  and minimal glue. For example, apply local licence rules after a maintained reader parses a lock file.
  - Cover the core, projects and products, including tests, workflows, general processing
    and repeated administration. Follow floor rules 7, 10 and 15, including dependency order.
    Maintained means a release within the last year and an unarchived repository, a first guess.
    Prefer fewer dependencies.
  - Compare correctness, reliability, upkeep, upstream quality, footprint, licensing, supply chain,
    speed, compatibility, portability, migration and future reading. Include likely reuse and imitation by
    future agents in total cost. Make sound patterns easy to find and reuse in code, tests,
    instructions, examples, configuration, workflows and structure. Challenge common mistakes.
    Reconcile instructions and behaviour at source, prioritising widely copied faults.
  - Before writing more than about 50 lines for one job, search the web and the language's registry
    for a maintained package. Name what you sought on a PR line opening `Looked for:`
    (`tasks/choices.md`). Write by hand only if cheaper overall. Show why on a PR line
    naming one of four exceptions. Size alone never suffices.
    - Small (about 50 lines or fewer, a first guess) and stable.
    - No package fits the project's own job, such as reading its settings.
    - Fitting a package takes more code than the job itself.
    - The package brings many dependencies or far more than needed.
  - In authorised work, reconcile assignments with decisions, inventories and shipped behaviour.
    Compare replacements on equivalent inputs, consolidate equivalent solutions
    and retire superseded work once proved. No new audit or blanket rewrite. Respect project choices
    including manifest "Differences" such as a product shipping without dependencies. A project picks
    its own tools. Nothing changes it.
  Reason: even a tiny reader of someone else's evolving format or language (YAML, shell syntax,
  a grammar, workflow files or Markdown) can demand years of upkeep. Held by reviews alone
  (`roles/shared/review-guidelines.md`).
- **A port or a rewrite states what it keeps.** By default a change that moves code proves behaviour unchanged. A port,
  or a part that is rewritten, states in its pull request what it keeps and what it is free to change. What it keeps
  is what the program owes: its rules, what it saves, what its users see. How the old code got there is not owed: the
  old tests' meaning moves, and the new code may be shaped anew. A proof that is exact by accident (a fingerprint of a
  whole run) may be taken again, with its reason, where the tests of the rules and the measured outcomes still hold.
  It does not mean that a split or a cleaning task may change what the program does. Reason: sameness proven line by
  line binds new code to the shape of the old. Held by the reviews alone, which read the statement.
- **A new project starts as rules with no screen.** By default the first code of a project that has rules of its own
  is those rules, run and tested with no display, and a plain view of their data; the display is added on top, as a
  system that uses them. Its first builder starts so. It does not mean that a project which stands is rebuilt, nor
  that one with no rules of its own invents some. Reason: rules that never import the display are tested, ported and
  run by a machine without it. Held by the shape check once the rules and the display are named systems; until then
  by discipline alone.
- **Near-copies are reported.** By default code that only looks like other code fails nothing. The trigger is a run
  of code that matches another once names and numbers are set aside: the copies check lists it on every run, and the
  audit's reader judges whether one function should serve both. It does not mean that such code is joined by rule:
  "One fact, one place" forbids a second copy of a fact, and code joined too early is harder to change than two plain
  pieces. Reason: exact copies were held, and copies that differ only in their names were up to 2.5% of a codebase
  that nothing saw. Held by the copies check's report.
- **A comment says why the code is so, never what changed**. By default a comment explains what a reader cannot
  see in the code: a reason, a limit, a pointer to where the reason is written; what changed, when and for which task is
  git's to hold, in the commit's message and the pull request's description. The trigger is a line of a comment that
  holds a mark of a change in the shape check's list (a change's heading such as "Changed:", what the code was, a
  change's date, the task that changed it; `core/scripts/shape-readers.mjs`, and the config's "changes", plain text a
  project adds), in a comment line's first 400 characters: the check counts them by file, those that stand are in its
  baseline and are worked down at the dose (`tasks/cleaning.md`), and a pull request that adds one fails, its builder
  moving the words to the commit or the pull request. It does not mean a pointer to an issue that gives the reason, a
  comment a tool needs, a rule on how many comments code has, nor a rewrite of the comments that stand. Reason: agents
  write such marks by habit and every later session pays to read them; one project held 13,461 such lines in 1,026
  files. Held by the shape check, whose list loses, in the pull request that finds it, a pattern that proves to guess.

**What has no mark here.** A hub, a file most others import: one that holds one small fact is as it should be, and
the audit's reader judges the others. The time a user waits on gets its own measure as its rule comes (#318).

**What the check reads.** JavaScript and TypeScript, JSX among them, C# and Python, each by a reader of its own
(`core/scripts/shape-readers.mjs`), the functions of each by the parser the core installs, and of C# and Python all it
reads; in C# what a file takes from another is read from its using directives alone. Of scripts that share one global space (no import, no
export), it holds that each file adds at most one name there and no two declare the same. Of every file's comments, it counts the lines that mark a change. It never runs the code it
reads, and never guesses: an import that leads nowhere it can tell and a file in another language are counted and said
on every run, never failed; a file of JavaScript, TypeScript, Rust, C# or Python its grammar cannot read whole, and one of
them past the size its reader takes or whose tree holds more nodes than it walks (`LARGEST` and `MOST_NODES` in `core/scripts/tree-walk.mjs`), is counted and said too, and one a pull request adds fails, saying its mend; the audit's reader holds
all that code to these rules. A baseline names the readers whose finds it lists, so a reader that comes later turns nothing red: what
stood is said until `--write` lists it. A project that has not written its config yet is held to the starter kit's own,
with each pull request's base as its baseline, from the sync that brings the check.

For Rust the check reads source functions in `.rs` files and closures with a block body, from the declaration
through the closing brace. It counts `if`, loops, match arms and their guards, `&&` and `||`. A match adds one
level of nesting. The same branch and nesting limits apply, with length advisory. It leaves out the configured
tests and items directly marked `#[test]` or `#[cfg(test)]`. It reports unread files, including syntax newer than
the installed grammar. It does not expand macros, choose build features, resolve imports, check boundaries or
run a compiler or tests. Record existing breaches on unchanged source with `--write`, against the pull
request's base (`SHAPE_BASE`).
