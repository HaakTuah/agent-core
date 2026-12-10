# How strong the tests are, and a test taken out

Read when a pull request deletes a test or weakens one (#253): the kind `test`. What the tests cost: `tasks/tests.md`.
How code is put together, its baseline among it: `tasks/code-shape.md`.

- **How strong the tests are is measured on the lines a pull request changes** (#253). By default the job that runs a
  project's tests runs its *mutation tool* on those lines through `core/scripts/strength.mjs`, which shows on the pull
  request how many of the faults put in on purpose a test caught, and fails nothing. The tool is any of development
  only, under the floor's rules for dependencies and licences, that writes the report `core/scripts/strength-report.mjs`
  sets out for any tool (#2265, point 6): the project's own, where the manifest's row names its command, which no
  script writes over; else the core's list's for the language of the project's code (`core/scripts/mutation-tools.json`),
  which the starter kit names in that row, and `core/scripts/mutation-tools.mjs --write` once the project's code or
  tests change what the list gives, where the row holds no command or reason of the project's own (#1107). Where neither gives one, or there are no tests yet, the row says `none` with
  that reason, and the strength check says it reads no report and measures nothing; else only the owner turns it off,
  with `none` and a reason of the owner's. The one condition that changes it: once
  the project's baseline stands, a fault that survives on a changed line and the baseline does not list fails, and the
  session writes a test that catches it; only where the fault changes nothing the program does, it lists it with that
  reason, as `tasks/code-shape.md`, "Never worse", says of any entry. The baseline lists what survives a whole run, which is the audit's,
  outside the suite and in a pull request that changes no code or test (`tasks/cleaning.md`): a debt worked down at
  the dose. It does not mean that a pull request runs the whole codebase, that a score is the aim, or that the tests
  that stand are rewritten on demand; a listed fault whose line the change rewrote stays listed, and any other fault on
  a changed line is the change's own. Nor does it mean that a project is asked for one tool by name: no step or check
  asks for Stryker. Reason: the projects lean on their suites as the proof that a
  change kept behaviour, and nothing measured whether a test fails where the code is wrong. Held by the strength
  check, which counts each kind of fault a file holds against what the baseline lists of it and fails a survivor past
  it, an entry that joins with no reason, and one dropped while its fault survives, and by the reviews of that reason;
  the row, by `tests/mutation-tools-test.mjs`; a project's own tool and what the check says where none is given, by
  `tests/strength-test.mjs`; that only the owner writes a `none` of the project's own, by none.
- **A test taken out or weakened is said.** By default a pull request keeps its tests and what they assert. The
  trigger is a pull request that leaves a test file with fewer lines that assert, deletes it, or skips a case in it:
  its builder names that file on the description's line `Tests changed:`, with why, and the reviewer rules on it,
  checking that the reason holds (#307). It does not mean that a test which proves nothing must stay, nor that an
  assertion only changed is named: it may be made stricter, and the check lists it for the reviewer, who rules on it.
  Reason: a measure on changed lines cannot see a test weakened elsewhere, and a test made to pass is the cheapest way
  to green. Held, in part, by the description check (`core/scripts/weakened.mjs` lists the lines, in the test files the
  *shape check*'s config names), which fails a description that leaves such a file off the line; an assertion loosened
  in place, or on a line of a call spread over several, no check tells without guessing, and the reviews read it
  (`roles/shared/review-guidelines.md`).
