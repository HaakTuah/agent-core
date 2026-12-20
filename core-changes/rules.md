# Writing a rule

Read in the core by whoever writes or changes a rule, or a size cap: the kind `rule`, the paths `floor/`, `roles/`,
`tasks/`, `tools/`, `kinds/`, `AGENTS.md`, `core-changes/`, `size.mjs` and `general.json`.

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
- **A rule of a game's kind moves to the core once a second game needs it** (#484, point 10). By default a rule a game
  writes for itself stays in that game, and an idea filed here as about its kind, or about every game, waits. The one
  condition that changes it: a second game needs the same rule, one that stands or one the owner has planned, and the
  idea's line joins `QUEUE.md` as any idea's does, on the owner's word. Then whoever builds that line writes the rule
  into the game module for the kind, or for every game, never for the game it came from, naming the kind, and the game's
  own copy goes at its next sync, as the game module says of its sync (`kinds/game/game-design.md`). It does not mean a
  game's rule is taken from it before the owner's word, nor that a kind with one game gets a part in the core. Reason:
  two games each held rules true of their kind (on what a request to a model may imply, on how fast a computer player
  may react), and a new game of that kind would have had to find them again. Held by none yet.
- **A rule is written to one pattern.** Whoever writes or changes a rule of the floor, the modules, `AGENTS.md` or
  `core-changes/` writes it in six parts: the default first, then the one condition that changes it; a trigger someone
  can observe ("a trial shows the stack misses a need stated in numbers", never `when performance matters`); one actor
  and one action, who does what; what it does not mean, where a reader could overreach; its reason, in one line; and
  what holds it (a check, in the form one can hold where there is one, as "A rule is written in the form a check can hold" (`tasks/rules.md`) says; a staged case or the
  audit), named under "What holds it" as "Every rule says what holds it" says. Kept out: adjectives that measure nothing
  (`clean`, `performant`), `should consider`, which binds no one, lists of preferred technologies, which date within
  months, and whatever a check's failure can say at the moment it matters (#254). A rule that stands and no change
  touches is the one exception: the audit of the core against itself (#259) brings it to the pattern instead. It does
  not mean a project's own rules are asked to take this pattern; they may be written the same way, and what holds them
  is listed as "A project's own rules name what holds them" (`setup/rules/holders.md`) says. Reason: in one evening three rules were read against
  what the owner meant, each for want of an observable trigger or a reason. Held in part by `scripts/general.mjs`,
  `scripts/pattern.mjs` and `scripts/holders.mjs` for the phrases in `scripts/general.json`, the marks of the
  pattern and agreement on named checks, with reviewers judging the rest ("A rule file changed").
- **Rules are written for any project.** The projects that take the core differ in what they build (a game, a program
  people rely on at work), where they are built (the cloud, the owner's own computer), who can read them (anyone, the
  owner alone) and how they release (every merge, a tagged build). A rule reads true in each, what differs is a slot,
  and what holds for one kind alone goes in a module of its own once its lines earn one ("A fact earns a module of its
  own by the measure"). Nothing changes it. In the floor or the modules, use words that fit every project they cover.
  When a project finds a word untrue for it, add the word to the list in `scripts/general.json` in the PR that rewords it.
  In new text, including additions under `archive/` and `reports/`, never use a gendered pronoun such as "he" or "his"
  for the owner. For example, write "the owner" or, where unambiguous, "they". Leave older records as they were.
  The owner's own words quoted with `>` and records moved word for word do not count as new text.
  Reason: projects differ and an owner may be anyone.
  Held in part by `scripts/general.mjs`, which checks the listed words and reads added lines under `archive/` and
  `reports/` for gendered pronouns.
- **A fact earns a module of its own by the measure** (#692, point 3). By default a line that holds for one fact about
  a project alone (a private repository, a host other than GitHub, an agent tool) or one kind of project (a product
  that is sold) stands in the module whose task it serves, beside the lines that hold everywhere. The one condition that
  changes it: the measure of what a session reads (`scripts/applies.mjs`, #692's point 1), taken again, names a fact
  or kind with no file of its own whose lines elsewhere come to 4 KB or more as earning one. Then whoever took the
  measure files it, and the builder of its line gathers those lines into a module of their own, read where the fact is
  read to be so (`tasks/rules.md`, "What can be read is never asked or declared"), as `tasks/hosts.md` is for the host, never by a
  setting a project gives. It does not mean a module for a line or two, nor that a module that stands goes when its
  fact falls under the mark, nor that a game's rule moves by it ("A rule of a game's kind moves to the core once a
  second game needs it"). Reason: on 28 November 2026 the measure found a private repository's lines at 1.4 KB in two
  files and a sold product's at 0.2 KB in one, while every file opened is a cost of its own. Held by `scripts/applies.mjs`,
  which names each fact or kind past the mark when the measure is taken, and its test; that the module is made and
  read where its fact is, by the review guidelines ("A rule file changed").
- **Where a file stands says whom it is for** (#692, point 2). By default each rule file of the core stands in one of
  three places, told apart by folder: what every project and the core read (`floor/`, `roles/`, `tasks/` and `tools/`,
  and `kinds/`, the folder for a kind of project: "The rules for a kind of project stand in a folder of their own");
  what a project reads and the core does not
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
- **The rules for a kind of project stand in a folder of their own** (#484, point 11). By default a module of the
  core that holds only for a kind of project stands in `kinds/`: a project used through a screen (`screens.md`), one in
  more than one repository (`repositories.md`), a team's (`teams.md`), and a game, whose base and a part for each kind
  of game stand in `kinds/game/`; any other stands where "Where a file stands says whom it is for" puts it, in
  `roles/shared/`, `tasks/` or `tools/` by who reads it. Nothing changes it. The trigger is a module added or moved:
  whoever adds or moves it puts it in `kinds/` where only a kind of project can need it, and where that rule says where
  any application can, the name it had kept and `scripts/moved.json` given its old path, so that a sync rewrites a
  project's own mentions of it. It does
  not mean that a module's words change in the move, nor that a kind is forced on a project whose owner says it is not
  one, nor that a kind with one project gets a module ("A rule of a game's kind moves to the core once a second game
  needs it"). Reason: nearly every module holds for any application, and a layout that keeps the few that do not among
  them makes a project name what it leaves out, where it could name what it is. Held, in part, by `scripts/read-total.mjs
  --compare`, which fails a module whose rules moved by a rename or join where `scripts/moved.json` leads nowhere from it;
  whether a module binds only a kind, by the design check's reading alone.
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
  with its places' bytes when the measure is taken, and its test, and by `read-total.mjs --compare` in the core's
  `own-description.yml`, which fails a split by place where the two halves' sum does not go down or a reader loses a file it read;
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
