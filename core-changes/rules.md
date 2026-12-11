# Writing a rule

Read in the core by whoever writes or changes a rule, or a size cap: the kind `rule`, the paths `floor/`, `roles/`,
`tasks/`, `tools/`, `AGENTS.md`, `core-changes/`, `size.mjs` and `general.json`.

- **The size caps keep the rules lean and decide nothing else** (`scripts/size.mjs`).
  By default what a role reads at its start, as its file under `roles/` names it, with the core's own `AGENTS.md`,
  which every session here reads at its start (#1202), stays under that role's cap, so whoever adds a rule there
  replaces text. Where a fresh session has read all the rules for room and found too little, whoever makes the change
  raises the role's cap one step, a whole KB, or `AGENTS.md`'s share of every role's, in the same PR, as "A mark on what every
  session reads" in `roles/shared/review-guidelines.md` says of any such mark. Where `main` itself
  stands past a cap, or the queue past its mark, because pull requests that each fitted merged together, it is a task
  to trim, which the scheduled look keeps, never a red that stops merging (#750, point 6): only a pull request whose
  own change takes a start or the queue past its cap, by growing it or lowering the cap, fails. It does not mean a rule is moved from where it belongs, cut short or
  left out to fit, nor another rule's reason, name or example cut to make room, save an incident's story or an issue
  number its archive item holds, a one-clause reason staying, where that is a valid trim
  (`roles/shared/review-guidelines.md`, "A trim is valid"), nor that a cap is raised by a task to trim. Reason: each
  start is paid at every task, and a cap that decided where a rule stands would hide it from who must keep it; under
  merge-on-green two rule changes can each fit and together pass a cap. Held by
  `scripts/size.mjs`, against the pull request's base, and `.github/workflows/size.yml`, which fails a raise of more
  than one step, and one in a PR with no "Leanness check:" comment; the task, by the scheduled look's reader of it
  (`scripts/look.mjs`, from `due` in `scripts/size.mjs`).
- **A rule is for what an agent can do** (#303). By default a rule moves here, into the floor or a module, only where
  it holds in every project, an agent can carry it out, and it makes the product better or sturdier, as the licence
  check does: an agent keeps the project within it, and the project is safer for it. It comes from a standing word of
  the owner's (`roles/shared/inbox.md`, "An order for now is not a rule"), with an item of the archive behind it, and
  goes into a module read only when a task needs it, with a check wherever a machine can hold it. Nothing changes it.
  The design check of a pull request that adds or changes a rule blocks one that fails this test. It
  does not mean that what only the owner can act on (a duty to an authority, a promise to customers, whether a law
  reaches a product) is a rule: it is information for the owner, kept out of the rule files, binding no session. The
  core names no project outside its archive and reports. Reason: agents do what a rule file says, needed or not, at
  more cost and no gain, and a rule that only blocks gives them nothing to do. Held by the review guidelines ("A rule
  file changed"), and the standing word by the staged case `order-for-now`.
- **A rule of a game's kind moves to the core once a second game needs it** (#484, point 10). By default a rule a game
  writes for itself stays in that game, and an idea filed here as about its kind, or about every game, waits. The one
  condition that changes it: a second game needs the same rule, one that stands or one the owner has planned, and the
  idea's line joins `QUEUE.md` as any idea's does, on the owner's word. Then whoever builds that line writes the rule
  into the game module for the kind, or for every game, never for the game it came from, naming the kind, and the game's
  own copy goes at its next sync, as the game module says of its sync (`tasks/game-design.md`). It does not mean a
  game's rule is taken from it before the owner's word, nor that a kind with one game gets a part in the core. Reason:
  two games each held rules true of their kind (on what a request to a model may imply, on how fast a computer player
  may react), and a new game of that kind would have had to find them again. Held by none yet.
- **Proof is sized to what a thing costs others** (#303). By default the design check of a pull request that adds a
  thing asks for a number that shows it pays only where the thing is text a role reads at its start, a check that can
  fail a pull request, a test that adds a tenth of its suite's time mark or more (`tasks/tests.md`), or a choice one
  pull request cannot reverse (`tasks/choices.md`); of anything else, a quicker test or a line of a module read on need
  among them, it asks none, and it holds a new measure to one a script counts, never a hand, that costs less than
  keeping the thing does. Nothing changes it. It does not mean a rule names no number: its line costs a line and is asked all
  the same ("Every rule says what holds it"); what is sized is the work of proving. Reason: proof that costs more than
  what it guards against is the overhead it was meant to cut. Held by the review guidelines ("A rule file changed").
- **A rule is written in the form a check can hold** (#887). By default a rule of the floor, the modules, `AGENTS.md` or
  `core-changes/` takes a form whose breach a check reads without guessing: whoever writes or changes one looks first
  for such a form, the rule as asked or one slightly different, writes it, and names the check under "What holds it".
  The one condition that changes it: the checkable form would change what the rule asks or protects in a way that
  matters a great deal; then the form only a reading holds is kept, and the pull request says why. The trigger is a rule
  written or changed: the design check reads each for it, and blocks one held by reading alone where a checkable form
  exists and the pull request gives no such reason (`roles/shared/review-guidelines.md`, "A rule file changed"); and at
  each pruning ("Rules are pruned by their numbers") the session that takes it proposes, for each rule with no holder,
  beside its other proposal, a slightly different form a check could hold, or why none exists (`form` or `noForm` in
  `reports/unheld/`; a proposal of a check, which holds the rule as worded, or that the rule describes needs
  neither). A project's design checks read its own rules the same way, from the release that brings it. It does not mean
  that a rule's purpose is bent to fit a check, that a rule is turned into a line a pull request declares where what it
  asks is what the work does, that a check that guesses is written, nor that a rule that stands and no change touches is
  rewritten for it outside a pruning's proposal. Reason: a rule a check holds need not be given to a session ahead of
  its work once release 7 (#692) begins, and is kept whether or not it is read, while one held by reading costs every
  session that reads it. Held, for the pruning, by `scripts/pruning.mjs`, whose test reads that the list gives each rule
  with no holder its checkable form or the reason it has none, or says it has neither yet, and whose `--record` refuses
  to end a pruning while a case, a move or a removal has neither; for the reason, in the core's own repository, by the
  description check (`scripts/pr-form.mjs`), which fails a pull request that adds or changes a rule no check (named by the
  path of a script, test, workflow or setup file, or by a setting `scripts/holder-form.mjs` lists: #1708) or staged case holds without a line `Reading only: <its lead>: <why>` under "What holds it"; whether a form exists, by no check,
  since none can tell without guessing.
- **A rule is written to one pattern.** Whoever writes or changes a rule of the floor, the modules, `AGENTS.md` or
  `core-changes/` writes it in six parts: the default first, then the one condition that changes it; a trigger someone
  can observe ("a trial shows the stack misses a need stated in numbers", never `when performance matters`); one actor
  and one action, who does what; what it does not mean, where a reader could overreach; its reason, in one line; and
  what holds it (a check, in the form one can hold where there is one, as the rule before says; a staged case or the
  audit), named under "What holds it" as "Every rule says what holds it" says. Kept out: adjectives that measure nothing
  (`clean`, `performant`), `should consider`, which binds no one, lists of preferred technologies, which date within
  months, and whatever a check's failure can say at the moment it matters (#254). A rule that stands and no change
  touches is the one exception: the audit of the core against itself (#259) brings it to the pattern instead. It does
  not mean a project's own rules are asked to take this pattern; they may be written the same way, and what holds them
  is listed as "A project's own rules name what holds them" says. Reason: in one evening three rules were read against
  what the owner meant, each for want of an observable trigger or a reason. Held by `scripts/general.mjs` with its list
  "phrases" (`scripts/general.json`), and by the review guidelines ("A rule file changed").
- **What can be read is never asked or declared** (#481). By default a fact about a project's set-up
  that can be read exactly, from its repository, its host, the tools at hand or the record of its past work, is read by
  a script, and a row of its manifest, or the owner's word, only overrides what was read; what the owner wants (a pace,
  a taste, what a product ships for, which kinds of choice the owner keeps) is no fact, is never guessed, and has a
  default the owner's word changes, so nothing waits on it. Where a fact cannot be read exactly, it has a default and an
  override, as a choice has. Whoever writes a rule or a slot that takes a fact about the set-up says where it is read
  from, or why it cannot be; each slot of the README's table carries one mark, `read:` with its reader, `choice:` with
  its default, or `cannot be read:` with the reason and a default; and a reader prints what it read, so a wrong reading
  is seen and overridden. It does not mean that a script guesses, nor that what only the owner can give (the personal
  terms, a setting on the owner's account, a certificate, the holder's name in a licence file, and whose word counts
  where the host cannot say it) is taken from elsewhere or given a default (floor rules 4, 11 and 14). Reason: a project
  that takes the core on trust sets nothing, so a rule that waits for a setting gives it its worst case. Held by
  `scripts/manifest-reads.mjs --core`, which fails a slot with no mark, a `read:` whose reader is not there and any
  other with no default; by each reader's own test; and by the review guidelines ("A rule file changed").
- **Rules are written for any project.** The projects that take the core differ in what they build (a game, a program
  people rely on at work), where they are built (the cloud, the owner's own computer), who can read them (anyone, the
  owner alone) and how they release (every merge, a tagged build). A rule reads true in each, what differs is a slot,
  and what holds for one kind alone goes in a module of its own once its lines earn one ("A fact earns a module of its
  own by the measure"). `scripts/general.mjs` fails a word in the floor or the
  modules that fits only some (`scripts/general.json`); a word a project finds untrue for it joins that list in the PR
  that rewords it. The owner is never "he" or "his" in new text: the same check reads each line a PR adds under
  `archive/` and `reports/` for a gendered pronoun, a line quoted with `>` (the owner's own words) and a record moved
  word for word aside, while the older records stay as they were.
- **A fact earns a module of its own by the measure** (#692, point 3). By default a line that holds for one fact about
  a project alone (a private repository, a host other than GitHub, an agent tool) or one kind of project (a product
  that is sold) stands in the module whose task it serves, beside the lines that hold everywhere. The one condition that
  changes it: the measure of what a session reads (`scripts/applies.mjs`, #692's point 1), taken again, names a fact
  or kind with no file of its own whose lines elsewhere come to 4 KB or more as earning one. Then whoever took the
  measure files it, and the builder of its line gathers those lines into a module of their own, read where the fact is
  read to be so ("What can be read is never asked or declared"), as `tasks/hosts.md` is for the host, never by a
  setting a project gives. It does not mean a module for a line or two, nor that a module that stands goes when its
  fact falls under the mark, nor that a game's rule moves by it ("A rule of a game's kind moves to the core once a
  second game needs it"). Reason: on 28 November 2026 the measure found a private repository's lines at 1.4 KB in two
  files and a sold product's at 0.2 KB in one, while every file opened is a cost of its own. Held by `scripts/applies.mjs`,
  which names each fact or kind past the mark when the measure is taken, and its test; that the module is made and
  read where its fact is, by the review guidelines ("A rule file changed").
- **Where a file stands says whom it is for** (#692, point 2). By default each rule file of the core stands in one of
  three places, told apart by folder: what every project and the core read (`floor/`, `roles/`, `tasks/` and `tools/`,
  the folder for a kind of project that #484's point 11 makes among them); what a project reads and the core does not
  (`setup/`: how a project takes the core in and keeps in step with it, and how the machine its agents run on is set
  up, its rule files in `setup/rules/`, which the reading script reads in a project alone); and what the core alone
  reads (`core-changes/`). Whoever adds a rule file to the core, or moves one, puts it in
  the place of those who read it, and a file of `core-changes/` opens "Read in the core by", as no file of the first
  place does. The one condition that changes it: a file that holds lines for two of the places stands where it does
  until "A file is taken or left whole" splits it, and until no file of `core-changes/` holds a line a project reads,
  the copy carries the folder as the core's text; once none does, `.gitattributes` keeps it out of the copy as it
  keeps `reports/`, `words/` and `tests/`. It does not mean that a file of the first place names no file of
  `core-changes/`: it names it as the core's, read in the core's own repository; nor that a record, a script or a
  template moves. Reason: on 28 November 2026 #692's measure found lines for the core alone inside modules every
  project takes (`tasks/tools.md`, `tasks/ways.md`, `tasks/cleaning.md` among them), and where a file stood told no
  reader whether it was for them. Held, in part, by `scripts/reading.mjs --check`, which fails a file whose folder and
  opening disagree.
- **Rules are rendered for a project only where the layout is not enough** (#692, point 4). By default a project's
  sessions read the core's rule files as its copy under `core/` holds them ("A file is taken or left whole") and look
  each placeholder up in the manifest. The one condition that changes it: the measure of what a session reads
  (`scripts/applies.mjs`), taken again in a project by the builder of #692's point 5 once its splits stand, the last
  change to the layout, finds more than a fifth of the bytes of the core's text a builder reads at its start not about
  that project or behind a placeholder. Then that builder files it, and the builder of its line
  weighs first the tool of #692's point 9, which gives one rule whole, its placeholders filled, when a check fires or a
  task touches its ground; what must still stand in a file at a session's start it renders: a script writes one file
  for each role from the exact copy and the manifest, the placeholders filled with the project's own paths and names
  and only the modules of the kinds the project is, and a check fails a rendered file that differs from what the
  script gives, while the copy under `core/` stays the source and the proof that it is the core's. It does not mean a
  copy cut by hand for a project, a template language in the rules or a setting an owner gives for
  what is read, nor that a rendering leaves out a line that applies to the project, which #692's point 7 weighs after
  its further trial. Reason: on 28 November 2026 the measure found a builder's start in each of the owner's projects 19% not about it or
  behind a placeholder (0.5 KB and 5.4 KB of 30.9 KB), while a rendering is a part written by hand, with a check of its
  own and a second move of paths in every project. Held, in part, by `scripts/applies.mjs`, which says in a project's
  run whether a builder's start passes the mark, and its test; that the rendering is then built, by the review
  guidelines ("A rule file changed").
- **A file is taken or left whole** (#692, point 5). By default the reading script and a project's manifest take or
  leave each rule file of the core whole, and no rule file holds a condition, a mark or a template that a script reads
  to keep or leave a part of it. The one condition that changes it: the measure of what a session reads
  (`scripts/applies.mjs`), taken again, names a file whose lines are for two of the places of "Where a file stands says
  whom it is for". Then whoever took the measure files it, and the builder of its line splits each file it names, each
  place's lines into a file of that place's folder, read by those who read them before and at the same moment, where
  what the core's readers and a project's read together goes down, each file opened counted, even where a reader opens
  one file more, and no reader loses a file it read before: the core's half as "A cut or a join lowers the total read"
  (`core-changes/cleaning.md`) sums it, a project's by the same sum taken as a project's copy reads it (`read-total.mjs`;
  #1778). It does not mean a template language in the rules, nor a split for a
  kind's or a fact's lines, which point 3's mark decides ("A fact earns a module of its own by the measure"), nor a
  split of the floor or the review guidelines but on the owner's yes to the list the measure gives (floor rule 3; #692,
  points 6 and 11), nor that a split takes a line that applies to a session out of what it reads, which #692's point
  7 weighs after its further trial. Reason: on 30 November 2026 the measure found 16 of the core's rule files holding lines for two places, 16.4 KB for
  the core alone in files a project reads and 14.1 KB for a project alone in files the core reads, while a condition
  inside a file would have every reader of it, and every check that reads the rules, read a template; and a split is
  weighed by what everyone reads as a whole (#469). Held, in part, by `scripts/applies.mjs`, which names each such file
  with its places' bytes when the measure is taken, and its test, and by `read-total.mjs --compare` in the core's size
  workflow, which fails a split by place where the two halves' sum does not go down or a reader loses a file it read;
  that the split is made, by the review guidelines ("A rule file changed").
- **The floor's start file keeps what any task can break and no check catches then** (#692, point 6). By default a line
  of `floor/security.md` stays where every session reads it at its start. The one condition that changes it: whoever
  adds or changes a line there, or takes the measure again, asks of each line whether a task in any case could break it
  and whether a check would catch the breach whole at that moment, before the act, with its mend, in every project, on
  no setting of the owner's; a line that no task, or only a task in a case it names and knows it is in before it acts,
  can break, or whose breach such a check catches, is a candidate for the floor's topics, read when a task is in its
  case, and the answers go in a dated record (`reports/<date>-the-floor-s-start-file-measured.md`). A candidate moves
  only on the owner's yes to the list of them, quoted in the pull request that moves it (floor rule 3), and goes out
  with the change to what sessions read once #692's point 13 finds it ahead. It does not mean a rule binds less where it
  is read later. Reason: on 30 November 2026 the measure found 3.5 KB of the file's 10.3 KB candidates, every one a line
  no task, or only one case, can break. Held by `tests/start-measured-test.mjs`, which fails a line no record measures;
  that a line leaves only on the owner's yes, by `scripts/pr-description.mjs`.
