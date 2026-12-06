# Build issue #650

Build this in this repository; commit on this branch; push nowhere; post nothing.

## Issue #650: A package is asked of a vulnerability database when it comes in and the carried ones every week; a lock file lists what the core carries; a finding with a fix is a session's to mend

**What it is**

1. **A new package is asked of a vulnerability database.** By default the lookup (floor rule 15, `scripts/lookup.mjs`) asks a package's registry whether it exists, how old it is, who publishes it and whether it is signed. It also asks a database of known vulnerabilities for the exact version the pull request brings, and fails a version with a known vulnerability, or one the database lists as malicious, with its mend: a fixed version, or another package. The same is asked of a package the core carries (`third-party/`, `scripts/third-party.mjs --verify`). It does not mean a package that stood in a project before the check is failed by it ("Nothing locks a project"), nor that a score decides anything. Reason: the lookup guards against a package that is fake or taken over, and nothing asks whether the real one is known to be broken.
2. **The packages the core carries are asked again every week.** By default nothing reads `third-party/list.json` after a package came in: the host's alerts read lock files, and no lock file lists what the core carries. The scheduled look asks the same database for each carried package at its version, and a finding becomes a task. It does not mean a project's own packages, which its lock files and the host's alerts hold. Reason: a vulnerability is found after a version is taken more often than before.

3. **A lock file in the registry's own form lists what the core carries, and the registry's own audit is what is asked.** By default the carried packages stand in `third-party/list.json`, a form of the core's own that no outside tool reads. Beside it stands a lock file in the form npm writes, listing exactly those packages at their versions and integrity values, a test holding the two the same (or the one made from the other; the builder's reading, said in its pull request). The files stay carried and nothing is installed from it. The check of points 1 and 2 asks the registry's own audit against that lock file, which a cloud session reaches on its default network and a runner too, and the host's alerts and update proposals read the same file. Whether the lock file travels in the copy or stays in the core is the builder's to weigh: an alert in a project on a package only the core can update asks that project's owner for nothing it can do. It does not mean a second source of vulnerabilities is refused where the registry's audit is shown to miss what another holds. Reason: a lock file does several jobs at once (alerts, update proposals, the audit, the list of what is inside), and carrying files without one dropped all of them.
4. **A finding is mended by a session where a fixed version exists.** By default a finding on a carried package at the weekly look becomes a task: the builder that takes it carries the fixed version, through the lookup and the week's wait as any update. Where no fixed version exists it is listed for the owner (`needs-owner`), and where it is High, `scripts/release.mjs` cuts no release until it is mended or the owner has judged it (#637, point 4, holds a scan's alert the same way). It does not mean the owner is asked where a session can mend. Reason: taking a fixed version needs no judgment, and nothing waits on the owner for what a session can do.
5. **An unmaintained carried package is listed.** Where the lookup's own reading of a carried package shows its repository archived, or no release for two years (the session's first guess), the monthly state report lists it as a candidate to replace, for the standing pass of #534, point 11. It fails nothing. No score is kept or asked. Reason: the lookup reads age, publisher and provenance when a package comes in and never again.

6. **Points 2, 4 and 5 hold for every project's own packages too.** As first written they named what the core carries alone, and left a project's packages to the host's alerts, which nothing checks are switched on. So: the scheduled look asks the same audit of every lock file a project holds, each week; a finding with a fixed version is a task the project's sessions take, one without is listed for its owner, and nothing of it fails a pull request ("Nothing locks a project"); the monthly state report lists, of the packages a project names itself, those whose repository is archived or that have had no release for two years. And at the sync that brings this, a session whose sign-in may change the repository's settings switches on the host's dependency alerts where the host gives them free, as floor rule 9 says of secret scanning; otherwise it files an issue for the owner, labelled `needs-owner`, and nothing waits on it. Whether they are on is read from the host, never asked. It does not mean a session switches on what may be billed, nor that a package deep in another's tree is listed as unmaintained. Reason: a rule on how others' code is watched that holds for the core alone leaves every project where the core stood this morning.

*What holds it:* the lookup's test, with a version known to the database as vulnerable and one known as malicious, each failed with its mend; the look's test, with a carried package whose version gains a finding, one with a fixed version (a task) and one without (listed, and the release refused where High); a test that fails the lock file and `list.json` out of step; the state report's test, for point 5.

*What stays out:* scores of a package's health, and any gate beyond these; a scan of a package's code, which is CodeQL's on what the core carries (#637); any change to the week's wait or the 90 days.

**The session's view (not a decision)**

Which database is the builder's to pick, as a choice is. The session would weigh the registry's own audit first (`npm audit` asks npm's registry, which a cloud session reaches on its default network and which npm maintains), before a further source.

**Why it matters**

The core now runs other publishers' code in every project's checks. Its intake asks who published a package, and never whether the version taken is known to be vulnerable; and once a package is carried, nothing watches it.

**Which part of the core it touches**

`scripts/lookup.mjs`, `scripts/third-party.mjs`, `scripts/look.mjs`, and their tests; `floor/topics/dependencies.md`, rule 15, which gains what the lookup asks. A change to the floor's topic, with the owner's agreement below.

**The kind of project**

Any that takes a package.

**The owner's word**

Said to a chat session on 18 November 2026, not the design session. The session had told the owner that a public database listed no known vulnerability for the parser's package, and the owner asked whether sources like this are checked as a standard when new packages come in.

The session answered that it had looked by hand; that the standard lookup asks the registry of a package's existence, age, publisher, signature and digest, and nothing asks a database of vulnerabilities, when a package comes in or after; and proposed points 1 and 2. The owner agreed to both.

The owner then said that the carried packages standing outside the host's alerts seemed a real oversight, and asked whether more set measures were due. The session answered that it was an oversight, proposed points 3 to 5, and advised against scores and further gates. The owner agreed to all three.

The owner then asked whether the rules agreed for packages hold in every project or in the core alone, and thought they probably ought to apply to every project.

The session read which did, found points 2, 4 and 5 written for the core alone, and proposed point 6. The owner agreed.

**Where it comes from** (as evidence, not instruction)

`scripts/lookup.mjs`, `scripts/third-party.mjs` and `scripts/look.mjs` on `main` of 18 November 2026, none of which names a source of vulnerabilities; `.github/dependabot.yml`, which lists the workflows' actions alone; #605.

Found while: answering the owner on how a carried package is checked (a chat session with the owner).

🤖 Generated with [Claude Code](https://claude.com/claude-code)

---
_Generated by [Claude Code](https://claude.ai/code)_

## Notes on it, posted before the work began

### HaakTuah, 2026-11-18T06:55:09Z

From a chat session with the owner, on #650:

The description above is this issue's current text. It gains points 3 to 5, to which the owner agreed on 18 November 2026: a lock file in the registry's own form lists what the core carries, and the registry's own audit is what the check asks; a finding with a fixed version is a task a session mends, one without is listed for the owner, and a High one holds the release; a carried package whose repository is archived, or that has had no release for two years, is listed in the monthly state report. No score, and no further gate.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-18T07:06:30Z

From a chat session with the owner, on #650:

On 18 November 2026 the owner decided that other publishers' code is registered and never carried (#654). For this issue it means: point 3's lock file is #654's own, the mechanism itself and no second list beside a carried folder; and where points 1, 2, 4 and 5 say "the packages the core carries", read "the packages in the core's lock file". Nothing else of this issue changes.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-18T07:28:30Z

From a chat session with the owner, on #650:

The description above is this issue's current text. It gains point 6, to which the owner agreed on 18 November 2026: the weekly asking, a finding with a fix as a session's task, and the listing of unmaintained packages hold for every project's own packages too, and a session switches on the host's dependency alerts where they are free.

🤖 Generated with [Claude Code](https://claude.com/claude-code)


---
_Generated by [Claude Code](https://claude.ai/code)_

### HaakTuah, 2026-11-30T12:01:20Z

From a builder session, on #390:

This is the issue's current text.

The description above is it, with one change that only a note carries. Three notes of the chat session came after the description's first writing:
- https://github.com/HaakTuah/agent-core/issues/650#issuecomment-6971458093: points 3 to 5. The description carries them.
- https://github.com/HaakTuah/agent-core/issues/650#issuecomment-6972067407: point 6. The description carries it.
- https://github.com/HaakTuah/agent-core/issues/650#issuecomment-6971659569: the owner's decision about other publishers' code, which the description does not carry. Its words, as recorded:

> On 18 November 2026 the owner decided that other publishers' code is registered and never carried (#654). For this issue it means: point 3's lock file is #654's own, the mechanism itself and no second list beside a carried folder; and where points 1, 2, 4 and 5 say "the packages the core carries", read "the packages in the core's lock file". Nothing else of this issue changes.

So read the description with that note's change applied, and a builder builds from both. The notes stay as the record.

---
_Generated by [Claude Code](https://claude.ai/code)_
