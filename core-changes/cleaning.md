# How the core's rule files are cut and joined

Read in the core by the sessions that read `tasks/cleaning.md`, with it: the kinds `cleaning`, `audit` and `sweep`.

- **A cut or a join lowers the total read** (#469; #2141). By default what a change to how the core's rule files are cut
  brings down is the sum of what the core's tasks read, each file opened counted as a cost of its own, never one file's
  size: `core/scripts/read-total.mjs` works it out from what the reading script gives each role and kind of task and
  from the last 30 merged pull requests, each read as the kinds of task its changed paths make it. A cut or a join is
  a file the reading script names added with text the base's files held, or taken out with its text standing in
  another; a file of new rules, one taken out whose rules go and a rename are none. Whoever cuts or joins such files
  runs it on the base and on the branch (`--compare`) and shows both in the pull request, which passes three
  conditions: the sum goes down; no reader, a role, a kind of task or a merged pull request's, reads more, its extra
  opens counted; and none loses a file it read before, unless the pull request says why it never needed it, on a line
  `Never needed:`. Where the floor's or the review guidelines' lines move on the owner's yes to the measure's list, the
  move named with its issue in `.github/read-total.json`, a merged pull request's reader that reads more only because
  its case now opens the topic that agreed list names does not fail the move, nor does a kind of task whose case that
  topic's opening names and that reads more only by opening it, by no more than the topic's opening and its pointer
  (#2311), while every role and every other kind of task reads less and the sum falls. It goes both ways: two
  files the same readers always open together are joined where the sum goes down by it, and a file of any size that
  several kinds of task open is a candidate, the core's audit's reader being shown those most read first (`--candidates`)
  and saying of each whether a part is all most of its readers need.
  It does not mean reading is cut by keeping a session from what its task calls for, nor anything in a project, whose
  copy of the core changes only by a sync and whose own files "Size asks" (`tasks/cleaning.md`) holds, nor a split of a
  file whose lines are for two places, which the core's "A file is taken or left whole" (`core-changes/rules.md`)
  weighs by what the core and a project read together. Reason: the lowest total has an optimum, since each file opened
  is a call and one more file a session can miss. Held by `read-total.mjs --compare` in the core's `own-description.yml`, which
  fails a cut or a join where a condition fails, an agreed move where a role or another kind of task reads no less, and
  any pull request whose tree's path patterns run past the total read's budget of steps, and by the state report,
  which gives the sum beside the last one's.
- **A role's start holds what any of its tasks can break** (#469). By default a line of a file a role reads at its
  start, as `scripts/reading.mjs` gives it, stays there only where any task of that role can break it, the test the
  floor's own file keeps; a line only some kinds of task can break moves to a module read when a task calls for it.
  Whoever cuts or joins a file read at a start puts the test to each line it moves or leaves; a line of the review
  guidelines moves so under the owner's agreement of 18 November 2026, relayed into its pull request (floor rule 3).
  It does not mean a size to reach, nor that a line any task can break leaves the start to make room, nor a rewrite of
  the files that stand, nor anything in a project, whose start files are the core's copy. Reason: what stands at the
  start is paid at every task, and one study of rule files found that they raise what a task costs without raising
  how often it succeeds. Held by no check yet: which tasks can break a line is a reading; `scripts/read-total.mjs`
  shows what a move saves.
