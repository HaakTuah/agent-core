 the core's scripts read what others shape, here and in each project that runs
   them from its `core/` copy. Each input below is data (floor rule 4), which the scripts it names check against its
   shape and refuse where it fails, as floor topic 5 asks, its hostile tests trying each case. Each answers in 5 s at
   most, as its hostile tests time it (`scripts/hostile.mjs`), and each JSON it parses is nested 200 deep at most
   (`scripts/guards.mjs`); its limits name what it reads beyond that.
   - Rust update targets, pins and Dependabot settings (`scripts/rust-updates.mjs`,
     `scripts/rust-versions.mjs`). Limits: 256 Rust paths of up to 256 characters each, one
     byte to check a regular file, 16 KiB per toolchain, three version numbers of up to
     five digits each, 256 KiB for Dependabot YAML version 2. Hostile tests: `tests/rust-updates-test.mjs`.
   - Node's release schedule and the least major in `.node-least` (`scripts/node-support.mjs`).
     Limits: one fixed public request without credentials or redirects, 4.5 s, 1 MiB decoded.
     One regular file up to 1 MiB, one positive major of up to 9 digits. Check that line's start, LTS
     and end dates in order, including alpha and maintenance dates where given.
     Hostile tests: `tests/node-support-test.mjs`.
   - the core's weekly capability sources (`core-changes/capability-sources.mjs`). Fixed public
     addresses, no credentials or redirects, 4.5 s per request. Decoded limits: 8 MiB for the
     combined changelog feed, 3 MiB for each long Markdown changelog and 1 MiB otherwise.
     Only RSS 2.0 feeds supply item digests. Unknown versions leave an observation gap.
     Only a digest survives. The scheduled look's own issue record (`core-changes/look-capabilities.mjs`):
     65,536 characters, fixed source names, SHA-256 digests and UTC dates through today.
     Hostile tests: `tests/look-capabilities-test.mjs`.
   - the project's data map and observation report (`scripts/data-map.mjs`). Limits: 1 MiB per regular
     file, a report path of 256 characters, a run ID of 128, names of 256 and needs of 512. All entries
     within the byte limit, first 10 missing positions shown. Hostile tests: `tests/data-map-test.mjs`.
   - Cargo metadata in `scripts/cargo-metadata.mjs`. Limits: one redirected regular UTF-8 JSON file,
     format version 1 only, 4 MiB total including all packages and edges. Two arguments (committed lock
     and isolated checkout root), paths, IDs and screened licence expressions up to 4096 characters
     each, names 64, versions and sources 2048. Longer expressions stay unreadable in the report.
     Only compare paths as text. Use the committed Cargo inventory limits below and
     10 seconds per Git call. Hostile tests: `tests/cargo-metadata-test.mjs`,
     `tests/cargo-workspace-version-test.mjs`.
   - the project's optional speed budget at the base and in the checkout and the project's measurements
     on standard input (`scripts/speed-budget.mjs`). Limits: 1 MiB per input, 100 costs each, 10,000 samples
     per cost up to 9,007,199,254,740,991, names up to 64 characters, labels up to 120, base revision up to
     256 characters and 5 s per git call. Hostile tests: `tests/speed-budget-test.mjs`.
   - the core's revisions and changes for the publishing record hold (`scripts/review-trial.mjs`).
     Limits: 2 commit IDs (3 at merge) of 40 lowercase hex digits, 16 MiB and 10 seconds per Git call.
     The status uses the pull request and files under the API limits below.
     Hostile tests: `tests/review-trial-test.mjs`.
   - a pull request's description: read by the description checks (`scripts/pr-description.mjs`, and the lines it asks in `pr-waits.mjs`, `pr-cost.mjs`, `pr-follow-ups.mjs` for follow-up issues, `pr-speed.mjs` for speed comparisons, `pr-number.mjs`, `pr-reasons.mjs`, `pr-head.mjs`, `pr-figures.mjs` for exact byte counts in the core, `pr-form.mjs`, which reads the lines "Reading only:", "Reads from:" and "Floor guide unchanged:", and `pr-obvious.mjs`, which reads the line "Taken as obvious:", beside it, and the line
     "Read for it:" by `scripts/reading.mjs`, and the line "Never needed:" by `scripts/read-total.mjs`, line by line);
     limits: none of its own on the text, which GitHub holds to 65,536 characters; 100 commits, one page; 8 s for the
     reading list's calls. A count names a file only in the head's listing (4 MB at most) or a start the core's
     `read-total.mjs` and `project-start.mjs` measure. The figures check takes no path to open or argument to git from the description.
     The speed check caps each table at 65,536 cells including padding and edge pipes, before Marked reads it.
     The hostile tests: `tests/hostile-pr-text-test.mjs`, `tests/pr-follow-ups-test.mjs` and `tests/pr-speed-test.mjs`.
   - the *purpose page* and the *progress file* at a pull request's head, a fork's among them, the page at the path the
     base's manifest gives: read by the description check's line for a queue planned from an outline
     (`scripts/pr-outline.mjs`, through `scripts/outline.mjs`'s reading), the page by `git show` at the merge commit,
     each task of the first milestone through gh; limits: 16 MB of git's answer, past which it fails, 1 MB of the page
     (`PAGE_MOST`), past which it is refused unread, 12 of the page's faults printed (`SHOWN`), the rest counted in one
     line, and 12 issues a run with those the check's other lines read (`MOST`), each one issue call and up to 3 pages
     of its notes, the rest named and asked nothing; in time, the job's 5 minutes, a 1 MB page read within 5 s; hostile tests:
     `tests/pr-outline-test.mjs`.
   - combined readings on a pull request, checked by `scripts/review-assessment.mjs`.
     Limits: the review comment limits below. Each session alias has up to 40 characters.
     The installed review policy, read by `scripts/review-every.mjs` and `scripts/meaning-kept.mjs`,
     accepts only a single mode (combined or paired), at most 1,024 bytes.
     The pruning reads direct protection findings (`scripts/check-findings.mjs`) from the same
     comments. It takes paths of up to 300 characters, one positive line or range up to nine
     digits, and local Git answers up to 1 MiB and 5 s each. Uncertain findings stay unassigned.
     Hostile tests: `tests/review-assessment-test.mjs`, `tests/check-cost-test.mjs`.
   - the comments and reviews on a pull request, their bodies and authors: read by the security-review check and the
     code-review wait (`scripts/security-review.mjs`, with the reading of effects and evidence in `scripts/review-assessment.mjs`, its counts in `scripts/review-every.mjs`, `scripts/review-codex.mjs`, `scripts/review-writers.mjs`, `scripts/review-stands.mjs`, `scripts/review-two.mjs` and `scripts/review-status.mjs`, and `scripts/code-review-wait.mjs`, with its reader of Codex's mentions, `scripts/codex-asks.mjs`) and the size check's reader of a
     "Leanness check:" answer (`scripts/size.mjs`), with the descriptions of merged pull requests by the tools reader
     (`scripts/tools-read.mjs`) and the order of checks and reviews through it (`scripts/stage-order.mjs`), and, of any
     pull request's, by the scheduled look's reader of late review findings (`scripts/look.mjs`, its reader
     `scripts/look-checks.mjs`, through
     `scripts/review-marks.mjs`), which puts a replier's login in a request's route, and by the wait from ready to merge
     (`scripts/merge-wait.mjs`, counting the owner's account's posted reviews and Codex's alone; its limits stand with
     GitHub's API answers below), and, of a month's, with the comments written in it on issues too, by the count of the
     rules each role cites (`scripts/cited.mjs`, for the state report, a text read only where an account the host lets
     write gave it, or Codex on a pull request's lines); limits: 64 MB of an answer (256 MB
     for the look's, the count's and for the security-review check's and the code-review wait's), 20 pages of 100 for the tools reader and 50 for the look's, every page for the review checks,
     whose jobs stop at 6 and 5 minutes. The count reads up to 50 pages of 100 closed pull requests for merges
     and up to 500 pages of 100 comments from each list (`issues/comments` and `pulls/comments`). If page 500
     of either list is full, the count reports the month unread (`scripts/gh-pages.mjs`). It reads a line as a
     heading only within 300 characters. The hostile tests: `tests/hostile-pr-comments-test.mjs`; for the closing attribution
     line, `tests/tools-read-test.mjs`; for the order's own reading of names, `tests/stage-order-test.mjs`; and
     for the count, `tests/cited-test.mjs`.
   - the monthly outcomes report's existing PR descriptions, review comments, and commit lists (`scripts/usage-attempts.mjs`).
     Limits: the outcomes reader's existing sample and budget, up to 65,536 characters per description or comment,
     positive safe comment IDs, model identifiers of up to 80 characters, and declared reader aliases. The report prints
     counts and at most four groups of requested settings per role. Model labels outside its public naming patterns are
     reported by effort alone. Hostile tests: `tests/usage-attempts-test.mjs`.
   - what a pull request changes, its files' paths and content and its commits, a fork's among them: read by the
     proofs of a pure sync, of a pure revert and of a change of comments alone (`scripts/pure-sync.mjs`,
     `scripts/pure-revert.mjs`, `scripts/comment-only.mjs`, `scripts/comment-only-yaml.mjs`),
     the words check (`scripts/general.mjs`, a forced text diff for rules and dated records, including the
     changed records' context to distinguish binary evidence on either side from words),
     the core's offline reading trial (`core-changes/offline-fix.mjs`, paths from a local Git comparison
     or a builder's plan, checked against regular files on the trusted base, no head source read),
     the licence check for standing model pins (`scripts/licences.mjs`, the raw NUL-separated Git diff
     from the base to the index, with both sides of candidate documentation read by object ID),
     the selection of tests (`scripts/select.mjs`, its limits and `git show` reads also in `scripts/select-reach.mjs` and
     `scripts/select-copy.mjs`, and its reader of the folders a file lists `scripts/select-folders.mjs`),
     including the C# files each test reaches (`scripts/select-csharp.mjs`), code missing from the parser's tokens
     (`scripts/select-csharp-text.mjs`), delegate declarations (`scripts/select-csharp-delegates.mjs`), what MSBuild
     and solutions build (`scripts/select-csharp-compiles.mjs`), MSBuild's `<Using>` items and files Git tracks
     beyond those the config reads (`scripts/select-csharp-project.mjs`), the tree a copy must be (`scripts/copy-tree.mjs`) and the lines
     a pull request adds under its manifest's "Differences" (`scripts/pr-reasons.mjs`), the numbers of the entries of
     `scripts/holders/` it adds or changes (`scripts/pr-number.mjs`, which reads a tree's regular files alone in four
     calls of git whatever their count, a link or a submodule refused with its mend), the rule files a checkout
     holds, the manifest too (`scripts/reading.mjs`, whose readers `scripts/pr-head.mjs` takes for the archive the keys
     of a description are read against, noting each link met and passing, and `scripts/rules.mjs` for the rules in
     them, which read only regular files in real folders of the checkout's own, a pipe or device as no file and a link
     at any depth refused with its mend, and the first tries the changed paths on the path patterns within 16 million steps for each
     reading, a run of it or a pull request's description, each with a budget of its own, past which every pattern
     left matches), its report on changed systems (`scripts/system-coverage.mjs`, the shape config up to
     1,048,576 bytes, 65,536 characters per issue and 16,777,216 path and issue comparisons,
     with only plain names and places from the config shown), the shape check (`scripts/shape.mjs`, its files as the branch holds them through
     `scripts/shape-files.mjs`, a link or what lies under one as no file, and each file of code by its reader through
     `scripts/shape-readers.mjs`: `scripts/code-shape.mjs`, `scripts/shape-csharp.mjs` and `scripts/shape-python.mjs`,
     and on the parser `scripts/javascript-functions.mjs`, `scripts/csharp-tree.mjs` and `scripts/python-tree.mjs`,
     none of it run. For ambiguous old function records without a PR base it can also
     compare HEAD or its first parent through the same file reader, with unchanged config
     and baseline (64 MiB each). On a new audit it reads its dated report through `scripts/audit-record.mjs`,
     as text only), the strength check's extra trials in the core (`scripts/strength.mjs` with
     `scripts/strength-cases.mjs` and `scripts/strength-branches.mjs`, which read changed JavaScript and workflow
     lines, changing a workflow only for the two named tests that read it as text and still match the base),
     and the rule
     files the total read sums and reads for a cut or a join (`scripts/read-total.mjs`, which prints each name, as
     `scripts/reading.mjs` prints a changed path, with its control and bidirectional formatting characters written out
     as `\uXXXX`, and reads a link, what is no regular file of the checkout's own, and a name a rule
     file gives that is absolute or holds a ".." segment as no file; and the config of agreed floor moves,
     `.github/read-total.json`, read bounded, any shape but lists of `floor/topics/` paths as naming none); limits:
     for the offline trial, 32 paths of up to 128 ASCII characters each, 1 MiB and 10 s per Git call,
     refusing on failure or overflow and withholding raw diagnostics. Otherwise 64 MB of git's answer (256 MB for the
     comments proof, the selection, the extra trials and the total read, 16 MB for the manifest and for the entries of `scripts/holders/`, a tree's list or all their text, past which it is
     reported unread), 256 MiB and 5 s per words check diff, failing if unread, binary records identified
     by a NUL in the first 8000 bytes and invalid UTF-8, 64 MiB for the model diff and 1 MiB per regular documentation blob,
     unreadable or oversized evidence giving no standing, and
     none in count, since every changed path is read, save the total read's 1 MB of a file's text, past which its size
     alone is counted, and 8 MB of all their text, 200 rule files (the only files of the core's own folder a project's
     half follows from a file it reads, each file scanned once a tree), 100 kinds of task, 300 names they give and 16
     million steps of each tree's tries, past which it fails with its mend; and of each file of Python or C# the
     selection reads through the shape check's readers (`scripts/shape-readers.mjs`), 500,000 characters of Python
     and 200,000 of C#, past which the parser reads none of it (neither functions, imports nor tokens), 2 s for the
     parser on each and 250,000 nodes in the tree it gives, past which the parser reads none of it either
     (`scripts/tree-walk.mjs`), while of JavaScript and TypeScript it gives the parser nothing, reading their imports
     without it; and of each file of code the shape check reads, those limits of its readers, with 500,000 characters
     of JavaScript or TypeScript, past which the parser tells none of its functions, and 64 MB of the file, past which it
     fails with its mend, and none in count, since every file its config names is read; one new audit report of
     at most 1,048,576 bytes through no link; of the extra trials, 1,048,576
     bytes per regular file through no link, 262,144 characters per workflow, the shape check's JavaScript limits
     (500,000 characters, 2 s to parse, 250,000 nodes), past any of which that file is left out, 15 s shared across
     trials with at most 3 s per test invocation and 100 locations shown; and of all the files a pull request changes together, 4,000,000 characters and 1.5 s of reading, of any
     one file of JavaScript, TypeScript or Python it leaves as it was, 4,000,000 characters, 1.5 s to link the files and follow
     the links from each test, a string a file that lists a folder holds past twice the longest path and 64 more read as naming none, and 3 s for the whole of it, the project's own files read too, past which the selection
     reads no more and runs the whole suite (`scripts/hurry.mjs`). The C# readers share these selection limits.
     The whole suite also runs past 4,000,000 bytes of additional C#, MSBuild and solution files together,
     4,000,000 characters of MSBuild files read for `<Using>` items or 4,000,000 characters of changed C# files
     read at the base by `git show`. The selection marks every C# file unsure if Git tracks a link or submodule
     anywhere, if Git cannot be queried or if an additional file cannot be read as UTF-8. Other triggers include
     a control character in a path the reader checks, `Directory.Build.rsp`, a `*.*proj` file other than a `.csproj`,
     a solution or filter that may build anything beyond the known `.csproj` files, or a file the SDK compiles
     to C# (`.razor`, `.cshtml`, `.xaml` or `.axaml`). For the selection's rules file (the manifest, or `AGENTS.md`), 1,048,576 bytes of
     a regular file, read by the manifest's reader (`scripts/core-path.mjs`), which here refuses a link where the
     manifest's other readers follow one, past which, or where it is a link, it is read as no rules file; and of the
     shape check's config it names, 1,048,576 bytes of a regular file reached through no link, past which, or where it is no
     such file, the whole suite runs; and of the files of a ready pull request of the repository's own branches and of the open one ahead of it on its line, as GitHub lists them, which the look's reader
     of two that change one file (`scripts/look-order.mjs`, which reads too the description of each open pull request of the repository's own branches, for the three issues it names at most, and the name of the branch each merges into, quoted and made plain too and never read, run or followed, and the default branch's, which it compares) takes as names alone, quoted and made plain and never read, run or followed, 256 MB of an
     answer, and a list of 3,000 files or more, which GitHub may cut, not read, the reading said unread; hostile tests: a file for each reader, `tests/hostile-pr-changes-pure-sync-test.mjs`, `tests/hostile-pr-changes-comment-only-test.mjs`, `tests/hostile-pr-changes-select-test.mjs`, `tests/hostile-pr-changes-copy-tree-test.mjs`, `tests/hostile-pr-changes-manifest-differences-test.mjs`, `tests/hostile-pr-changes-read-total-test.mjs`, `tests/hostile-pr-changes-reading-test.mjs` and `tests/hostile-pr-changes-shape-test.mjs`, for the
     shape check's readers' own limits (a file past the largest, a tree past its nodes, a grammar past its time, a file that never closes)
     `tests/code-shape-functions-test.mjs`, `tests/shape-readers-csharp-test.mjs` and `tests/shape-readers-python-test.mjs`,
     for the offline trial `tests/offline-fix-test.mjs`, for the words check `tests/general-test.mjs`,
     for standing model pins `tests/licence-weight-digests-test.mjs`, for changed systems `tests/system-coverage-test.mjs`,
     for the audit report `tests/dose-test.mjs` and `tests/audit-record-test.mjs`, for the
     rules file and the config `tests/select-test.mjs`, for C# `tests/select-csharp-test.mjs`,
     `tests/select-csharp-compile-test.mjs`, `tests/select-csharp-held-test.mjs`,
     `tests/select-csharp-msbuild-test.mjs`, `tests/select-csharp-unsure-test.mjs` and, timed,
     `tests/select-csharp-slow-test.mjs`, for the entries' numbers, `tests/pr-description-entries-test.mjs`, and for the look's reader
     `tests/look-order-test.mjs`, and for the extra strength trials `tests/strength-cases-test.mjs` and `tests/strength-test.mjs`.
   - a *progress file* as a pull request changes it, a fork's among them, the path a project's manifest gives it, and
     GitHub's list of open issues: read by the queue's reader (`scripts/queue.mjs`), and by the scheduled look's reader
     of the work standing still (`scripts/look.mjs`, its reader `scripts/look-pulls.mjs`, through `queue.mjs`'s placing
     and reading), with the open issues titled as the orchestrator's notice and their authors' rights, and of the pull requests that would merge out of order (`scripts/look-order.mjs`, which takes the file through `look-pulls.mjs`'s `progressRead` and reads its lines with `queue.mjs`'s `linesOf`), and, with the file
     as each commit since the newest release holds it, GitHub's list of the issues closed since it, and for each line
     closed its issue, its closer's right and, where that closer is no writer, its events and the pull requests of the
     commit that closed it, by the reader of
     whether a release's trial is due (`scripts/release-due.mjs`, which the look runs); limits: 1 MB of the file, past
     which it is refused unread; 64 MB of an answer (256 MB to the look) and 100 pages of 100 for the open issues (30
     for the closed), past which it stops; 100 individual issue reads per queue command, past which `--check`
     notes what it left unread and `--clear` writes nothing; 10 pages of an issue's events back from the newest and 100 closes a
     reading, past which a close is unread; for the local `--trace` a single issue number (9 digits) and
     optional comment number (20 digits), 20 lines shown per list; for the look, the search's first page and five authors' rights; hostile
     tests: `tests/queue-trace-test.mjs`, `tests/queue-test.mjs`, `tests/queue-form-test.mjs`, `tests/look-test.mjs`, `tests/look-order-test.mjs`, `tests/release-due-test.mjs`.
   - records supplied to `scripts/queue-recovery.mjs` for a local trace. GitHub REST issues,
     pulls, issue comments and commits from the named repository, read as data, no URLs
     followed, limits: repository 140 characters, issue 9 digits, stdin 4 MiB of JSON,
     depth 24, 500 records (one level of pages allowed), URLs 256 characters, text fields
     65,536 characters, 500 related threads and 500 comment links, 20 results per list.
     No network or timer, hostile tests: `tests/queue-recovery-test.mjs`.
   - a project's issue templates in `.github/ISSUE_TEMPLATE/`, read at setup and sync by
     `scripts/issue-forms.mjs` and the headings step. Only regular files count for matching kit
     text or reading headings. The limits: 65,536 bytes each, no separate count beyond the project's
     file list. For hostile tests: `tests/sync-own-files-test.mjs`.
   - issues, their comments and labels: read by the labels check (`scripts/labels.mjs`), the stand-in's and the reviews'
     records (`scripts/stand-in-record.mjs`, `scripts/review-record.mjs`), the scheduled look (`scripts/look.mjs`,
     with `scripts/look-keep.mjs` and `scripts/look-pulls.mjs`), the reader of whether a question filed from a project
     says its rule's reasons (`scripts/reasons-said.mjs`, beside the labels check, on the open issues it gathers, a body
     read in steps that take time in step with its length), the
     inbox (`scripts/inbox.mjs`, which sends GitHub GETs alone, and in a GitHub job reads its token's grant of issues
     from the workflow that started it, at the commit GitHub names, through `scripts/parse-yaml.mjs`; #1363) and the
     personal terms' take-out (`scripts/issue-terms.mjs`, which edits only an
     insider's text), the orchestrator's lease (`scripts/lease.mjs`, at each wake and in the look), the ideas a call of the
     stand-in's missed (`scripts/stand-in-missed.mjs`, in the look, which like the open ideas report reads from the
     earliest filing where known and skips comments where no idea is open: of the owner's comments on open ideas and
     verdicts on any issue, the issue, time and body, a comment whose issue's number is in no form dropped; of the
     open ideas their number, above 0, title, opener and filing, never a pull request's; and the events of at most 100 of those a call missed by
     their filing or take-up, of which it keeps the last label `enhancement`'s time; each title written into the look's
     issue as a span of code, no more than 100 of them), and the age of the
     open bugs (`scripts/bug-age.mjs`, in the look: of each open bug its number, above 0, opening time, labels and
     opener alone, one counted only where an owner or GitHub's job opened it, the right of at most 10 other openers
     GitHub calls the repository's, each a person's login, read as the security-review check reads one, oldest bug
     first, one not read counting as none and their number said; of the open pull requests the
     look already lists, the first 65,536 characters of a description, for the issues and the inbox's files it closes
     or names; where issues cannot be read and the inbox is its folder, each file of the repository's own, at most
     1 MiB, and git's time of the commit that added it; and 100 bugs of each kind in its issue); limits: 256 MB
     of an answer (16 MB for the inbox's own), 500 pages of 100 (a full 500th page leaves the comment history
     unread for the two records, missed ideas and `scripts/pruning-read.mjs`), for the take-out 1,048,576 characters of a text, past
     which it is left unread, and the first 100 edits of its history, and for the lease 16 MB of an answer, 10 pages of
     30 comments from the newest and 60 s a call. Lease records take only unedited comments up to 4,000 characters.
     For personal tasks, `scripts/issue-assignment.mjs` takes one login (up to 39 characters) from
     `core-manifest.md` (64 MiB in the look, 1 MiB without links in the take-out) or, absent an owner row,
     the repository holder. GitHub must identify the holder as a matching `User` to assign them.
     Given a positive safe issue number, the helper verifies the login in the issue's assignees
     or in the assignees returned by the add request. A reported type for the match must be `User`.
     Updates use the returned issue with the same number. Session looks check open tasks by fixed
     titles in the existing `by:look` list, reporting no issue text. Both this list and the private-run
     lookup reject incomplete reads at 500 full pages of 100. On this path `gh` allows 256 MiB per
     repository or issue list reply and 16 MiB per write reply, with no explicit timeout.
     The dry sync check (`scripts/core-moved.mjs`) reads only open notices from the clone's
     GitHub origin. It allows 10 seconds across issue pages (16 MiB each), including any
     repository owner check (5 seconds, 1 MiB). It never writes. Only the job or the verified
     person can file a personal notice. Preserve open claims and holds across newer copies.
     Injected readers and writers have their own limits.
     For hand-off size alone, `scripts/lease.mjs` reads the description or gathered note from those answers,
     up to 65,536 UTF-16 code units per text. It reports an unknown size if it cannot establish the current text.
     For a pending wake or claim, `scripts/lease-wake.mjs` reads a UTC second (20 characters) on the lease
     or the hand-over's host time and checks one matching-refs answer for the exact stop branch under those limits;
     `scripts/lease-builder-starts.mjs` reads those same bounded comments once for a `new-lane.mjs` sample, with one
     open lease with a valid owner-account login among the first 100 issues in its query. It checks page counts and
     host comment times before using the history. It takes only a matching positive safe PR
     number (at most 16 digits) and a validated ISO time from the leading start records in an unedited owner-account
     comment. Lease timing is optional and a start inconsistent with host times is dropped;
     with the lease's sessions, the checkout's commits that name one, by the reader of the orchestrator's own commits
     (`scripts/built-itself.mjs`, in the look): git's list of their hashes and times, each one's message and its
     changed paths, NUL-separated, none of them printed; limits: 16 MB of git's answer and 60 s a call, past which the
     reading is said unread, 500 commits of one session over the look's reach, past which none is read and the reading
     is said unread, a commit dated past the look's own time, which is not read, and 65,536 characters of a message,
     past which it names no session. For the current lease, `scripts/queue-only-look.mjs` takes
     the same session lines (65,536 characters per message, 16 MiB and 60 s per git call)
     on the look's open pull requests from the repository's own branches (a full 50th page
     of 100 leaves the list unread). From each pair of 40-digit hexadecimal base and head
     hashes it reads the paths changed since their merge base and, for the progress file alone,
     non-merge commits outside the base. It prints only positive safe pull request numbers.
     Missing history or an incomplete list cannot close the issue;
     hostile tests: `tests/hostile-issues-test.mjs`, for the reasons `tests/reasons-said-test.mjs`, for assignment
     and the take-out `tests/look-assignment-test.mjs`, `tests/look-monthly-test.mjs` and `tests/issue-terms-test.mjs`, for the lease
     `tests/lease-test.mjs`, `tests/lease-wake-test.mjs` and `tests/lease-builder-starts-test.mjs`, for the commits `tests/built-itself-test.mjs` and `tests/queue-only-look-test.mjs`, for the ideas missed
     `tests/stand-in-missed-test.mjs`, for comment pages `tests/comment-pages-test.mjs`, and for the bugs' age `tests/bug-age-test.mjs`.
   - the open Dependabot alerts' fields (never an advisory's text), the open pull requests' titles, branches, descriptions
     and authors, and the titles and authors of every issue, whatever its label, never a pull request's: read by the daily reading of the alerts (`scripts/alerts.mjs`),
     which counts a pull request only of Dependabot's own login and reads its description only ahead of the first
     `<details>`; limits: 256 MB of an answer, every page of the alerts within it, 500 pages of 100 for the pull
     requests and the issues, 300 characters of a title and a branch and 65,536 of a description; hostile tests:
     `tests/alerts-test.mjs`.
   - whether a project's repository is private, read by `scripts/host-private.mjs`:
     - from the event of GitHub's job, for its own repository alone;
     - else from gh;
     - else from GitHub's API with no sign-in, in a Node process of its own, run with no token of gh's or GitHub's and
       through the proxy its environment names;
     - else from `CORE_PRIVATE`, `true` or `false`, which the gate of `pure-sync.mjs` clears;
     - the repository named by the clone's origin, or, where that is a folder that is itself a clone, by that folder's
       origin, at most four deep, never a folder on another machine: an origin that begins with two slashes or
       backslashes, as written or once mapped, as a UNC or device path does, is not followed, and names none; the
       origin read from the clone's own config, no include followed, and git not run where the clone's git folder (a
       `.git` file's or link's) or the common folder it names lies on another machine, a worktree on this machine read;
       and no path it probes or reads, nor one git reads, opened where a link on its way, followed link by link without
       opening it, names a folder on another machine, each file that names a folder read as git reads it, and git given
       the git folder and work tree so found, so it searches no folder above and takes no work tree from the config;
     - limits: 16 MB of gh's answer; 20 s for the read with no sign-in, and 30 s for its process; of each answer only a
       boolean field `private` is taken, from the read with no sign-in only with status 200, all else reading nothing;
     - hostile tests: `tests/host-private-test.mjs`.
   - a project's release and reporting observations (`scripts/build-parts.mjs`). Limits: one generator result
     of 16 MiB, one positive safe integer release ID, 1000 assets with SHA-256 digests, a repository name of
     140 characters and one exact reporting URL. Hostile tests: `tests/build-parts-test.mjs`.
   - what GitHub's API answers, releases and tags, runs and checks, pull requests, whose account holds a repository (the
     workflow's event too) and an account's rights to it: read by `scripts/core-moved.mjs`, `scripts/releases.mjs`,
     `scripts/wait.mjs`, `scripts/stalled.mjs`, `scripts/core-cost.mjs`, `scripts/clean-merges.mjs`,
     `scripts/security-review.mjs` with its readers (the entry on comments and reviews above), `scripts/merge-line.mjs` with `scripts/merge-line-measure.mjs`, the open inventory for `scripts/new-lane.mjs`, the wait from ready to merge (`scripts/merge-wait.mjs`, the pull requests' timelines, inline comments and their commits' checks, from the scheduled look), `scripts/runners.mjs`, `scripts/stage-order.mjs`,
     `scripts/tools-offer.mjs`, the owner's settings (`scripts/owner-settings.mjs`: a repository's settings, its default
     branch's rules and its secrets' names, never a value) and the scheduled look's reader of the default branch's newest commit, read as a time
     alone (`scripts/look.mjs`, in `scripts/look-pulls.mjs`), the scheduled look's reader of the core's own repository for its secret scanning and its push protection (`scripts/look-host.mjs`'s `scanningOf`, one read of the repository's answer through `ghAsk`, of which it takes the booleans `private` and `permissions.admin` and each scanning state, and nothing else), and
     an account's rights by the code-review wait (`scripts/code-review-wait.mjs`), the scheduled look
     (`scripts/look.mjs`, in `scripts/look-pulls.mjs` and `scripts/look-checks.mjs`) and the size check
     (`scripts/size.mjs`, from `size.yml`) through `review-writers.mjs`'s
     reader, a repository's default branch and the pull requests merged into it in the days asked, at most 3,650, with
     the files each added lines to, by the reader of busy records (`scripts/busy-records.mjs`, each answer refused where
     it is not of the form read, a file's name printed on one line), and a pull request's one file and the issues its lines name, by `scripts/queue-only.mjs`; limits: 1 MB of
     an answer to `core-moved.mjs` (except the open notices above), `releases.mjs` and `tools-offer.mjs`,
     64 MB or 256 MB to the others, 30 commits and
     30 s each for the green main of `releases.mjs`, 30 merged pull requests for the wait, 50 pages and, a lane, 11 commits for the
     stalled look, 200 for the cost, 10 for the merge line, 10 pages of 100 open PRs for lane starts, 50 pages of 100 of the merged pull requests and 500 of a
     pull request's files for the busy records, and for the wait from ready to merge 31 merged pull requests, 10 pages of a timeline, of the open ones or of a pull request's inline comments and 10 commits' checks a pull request, 20 s for the tools' offer, 30 s for the host's account, 16 MB and 30 s
     each of at most five reads for the owner's settings and one for the look's read of the repository, a name it prints being text alone of at most 100 characters,
     and 20 checks named, and for
     `queue-only.mjs` 16 MB of an issue's answer and 3 pages of its notes, 12 issues, the pull request's answer, the
     first page of its files and the comparison that gives them read whole, at GitHub's own size (its count of one
     file read first), 1 MB of the progress file, 240 characters of a line it adds, 90 s and a job of 3 minutes;
     for the optional stalled inventory, 50 pages of 100 open pull requests, 64 MiB of projected JSON and 30 s per page,
     and 200 levels of JSON nesting. It reads positive safe pull request numbers, a head repository name, head and base
     branch names of up to 255 UTF-8 bytes, a 40-digit head SHA, a draft boolean, label names of 1 to 50 characters,
     and descriptions of up to 256 KiB. The description supplies a hash, hand-off presence, at most 3 issue references
     and up to 200 UTF-16 units of declared wait text. Unavailable fields stay unknown and a multi-page read flags
     possible omissions. This mode reads the base branch name. It makes no per-pull-request reads.
     hostile tests: `tests/hostile-github-test.mjs`, for the inventory `tests/stalled-input-test.mjs` and `tests/stalled-test.mjs`, for the look's read of the repository `tests/look-order-test.mjs`, for lane starts `tests/new-lane-test.mjs`, for the wait from ready to merge `tests/merge-wait-test.mjs`, for the busy records `tests/busy-records-test.mjs`, and for the last `tests/queue-only-test.mjs`.
   - a lane's declared wait and GitHub's evidence for it (`scripts/wait-facts.mjs`, for the stalled lanes and the
     daily look). Only the current repository's own branches. Resolve a leading local item number there alone.
     Compare runs and statuses on the listed head, the branch's last activity, reviews and comments.
     Missing evidence stays unknown. Reports add only PR numbers and fixed advice.
     limits: 256 KiB per description, 9 digits per item, 255 bytes per branch, 40 hexadecimal digits per head.
     Additional reads take up to 64 MiB and 30 s each, 1 issue per distinct item, 1 activity per branch and up to
     500 pages of 100 per list (the stalled reader reuses its 30 pages per comment list).
     hostile tests: `tests/wait-facts-test.mjs`.
   - the account login, the repositories it owns or works in as a collaborator, named repositories, their ownership
     and access answers, and code search hits: read by `scripts/state-report.mjs --projects`. A fork is the account's
     own only if it also owns the parent and source. Only its own public projects are named. Code search supplies
     candidates whose manifests must still allow sharing. limits: 256 MiB per gh answer, up to 500 listing pages
     requesting 100 rows apiece, one code search answer with no separate hit cap, and no script deadline. Discovery
     metadata parsed by `parseBounded` allows 200 nesting levels. Code search uses plain JSON parsing.
     hostile tests: `tests/state-report-test.mjs`, `tests/cited-test.mjs`.
   - a candidate's `core-manifest.md`: read by `scripts/state-report.mjs --projects` from GitHub's contents answer.
     It requires a single line pinning this core and, for a candidate reached only by sharing, a single unambiguous
     sharing row that says `yes`. The path in the pin is parsed as text. Only a 404 counts as an absent manifest.
     limits: one 256 MiB gh answer per candidate, JSON nested at most 200 levels, at most 1,048,576 UTF-16 code
     units of decoded manifest, a 40-digit lowercase hexadecimal pin and no script deadline.
     hostile tests: `tests/state-report-test.mjs`, `tests/cited-test.mjs`.
   - each project's newest GitHub issue labelled `by:look`: read by `scripts/state-report.mjs --projects`. It uses
     the greatest `State report, YYYY-MM` title from the project's owner or GitHub Actions, excluding pull requests.
     limits: 256 MiB per gh answer, JSON nested at most 200 levels, up to 500 pages requesting 100 rows apiece,
     a 21-character title and no script deadline. hostile tests: `tests/state-report-test.mjs`.
   - the project's closed pull requests and each monthly merge's file list, read by
     `scripts/state-report.mjs` through `scripts/cited.mjs` and `scripts/labels.mjs`. Only counts
     leave the report. Limits: 256 MiB per gh answer, 200 JSON levels, 100 rows per page and no
     script deadline. At most 50 pages of closed PRs. If the window is still open, the month
     is unread. Only positive safe PR numbers enter file requests. At most 30 pages of files
     per merge. Refuse a list at 3,000 files or a mismatch with the supplied file count.
     Each path, including both names of a rename, takes 1 to 4,096 UTF-16 code units.
     Hostile tests: `tests/state-report-test.mjs`, `tests/cited-test.mjs`.
   - the selected report's counts, waits, rule citations and public outcomes: read by `scripts/state-report.mjs`
     through `countsFrom`, `citedFrom` and `outcomesFrom`. Output is rebuilt from recognised forms and the core's
     own rule names. The pin is shown only for the account's own public project and outcomes only for public projects.
     limits: within the issue answer above, no separate body, line count or time cap. Count fields use up to
     9 decimal digits, share percentages up to 3, and pins 40 lowercase hexadecimal digits. Waits use up to
     6 integer digits and 1 fractional digit for the wait, 9 digits for billed minutes and 3 for sample size.
     Citation lines allow 4,096 UTF-16 code units, 7 digits for text and frequency counts and 5 for rule counts.
     Outcome labels and values allow 120 and 300 characters respectively.
     hostile tests: `tests/state-report-test.mjs`, `tests/cited-test.mjs`, `tests/outcomes-test.mjs`.
   - GitHub's open pull requests for `stale-reverts` in `.github/workflows/security-review.yml`.
     The job checks statuses only after every page succeeds. It skips drafts and includes heads
     when the optional boolean `draft` is absent. limits: one array of at most 100 entries per page,
     40 lowercase hexadecimal digits per selected head SHA, 30 seconds per list request and
     3 minutes for the job. hostile tests: `tests/security-review-workflow-test.mjs`.
   - the repository's open pull requests, each one's number, its head's commit and its head's and base's repositories,
     a fork's among them: read by the check that a head comes from a branch of the repository itself
     (`scripts/own-head.mjs`, for `scripts/pure-sync.mjs`, `scripts/pure-revert.mjs` and `scripts/attached.mjs`), which compares the repositories
     by the host's number for each alone, says a pull request's number only where it is a number and no name the answer
     gives, and shows nothing where a field is missing or of another shape; limits: 64 MB of an answer, the pages none
     of their own, the 64 MB bounding them all, 60 s; hostile tests: `tests/pure-sync-test.mjs`.
   - GitHub pull request, issue event, workflow run, job, check run and annotation responses for the optional
     `scripts/ready-evidence.mjs` reader. limits: 16 MiB and 30 s per response, up to seven reads,
     up to 100 runs, jobs or checks per page, 99 issue events with names up to 64 letters
     or underscores, two draft annotations, positive safe identifiers,
     40-digit commit hashes and job names and builder inputs of up to 512 characters each.
     hostile tests: `tests/ready-evidence-test.mjs`.
   - GitHub's answers on a branch's open pull requests into the default branch, the list and one pull request's state,
     base, head commit and whether it merges, a fork's among them: read by the personal-terms check's step "What the
     push brings" (`.github/workflows/personal-terms.yml`, through curl and jq), to tell whether a pull request's own run
     reads the push; an answer that is not one JSON value of the shape read, a number no whole one from 1 to
     999,999,999 or a mergeable no true, false or null, is refused and the push read there, never left to a pull
     request; limits: 1 MB of each answer, nested 200 deep, 15 s a call, 6 tries 4 s apart, the job's 5 minutes; hostile tests:
     `tests/personal-terms-test.mjs`.
   - the shape baseline and configuration at and since the last audit, for the scheduled look
     (`scripts/dose-history.mjs`, `scripts/dose.mjs`). Limits: 500 first parents plus one boundary,
     32 changes to the two paths, 1 MiB per configuration, 16 MiB per baseline and 32 MiB of
     baseline contents in total. Only regular Git blobs. Up to 1 MiB per listing and a 5 s
     budget for Git calls. Missing or incomparable evidence leaves an open audit alone and
     keeps the owner reminder when due. Hostile tests: `tests/dose-test.mjs`.
   - a project's configs of the core's checks, its manifest, its `SECURITY.md` and the optional
     SECURITY.inputs.md named under rule 5: read by the copies, shape, size,
     licence and manifest checks (`scripts/copies.mjs`, `scripts/shape.mjs`, `scripts/size.mjs`,
     `scripts/reading-size.mjs`, `scripts/licences.mjs`, `scripts/manifest-reads.mjs`), the sync and its steps
     (`scripts/sync.mjs`, `scripts/steps.mjs`), the test audit (`scripts/test-record.mjs`),
     the reader of the checks that read nothing (`scripts/read-nothing.mjs`,
     from the steps and the state report, listing files by the shape check's own lister) and the scheduled look
     (`scripts/look.mjs`). Limits: 64 MiB per file the steps read, past which it is reported unread.
     The audit reads up to 1 MiB per rule file (`scripts/own-read.mjs`) and reports unavailable references.
     For both readers the separate list is one regular file at the root listed by Git, never a link
     (`scripts/own-files.mjs`, `scripts/step-checks-hostile.mjs`).
     The shape baseline accepts at most one source position per listed function, in order and
     up to the 250,000-node parser limit (`scripts/shape-baseline.mjs`, 64 MiB for the shape
     check and 16 MiB for the dose). Hostile tests: `tests/shape-length-test.mjs`.
     No further count limit on a project's own configs. The readers' hostile tests: `tests/test-record-test.mjs`,
     `tests/hostile-configs-copies-test.mjs`, `tests/hostile-configs-reading-size-test.mjs`,
     `tests/hostile-configs-shape-test.mjs`, `tests/hostile-configs-size-test.mjs`,
     `tests/hostile-configs-manifest-reads-test.mjs`, `tests/hostile-configs-manifest-link-test.mjs`,
     `tests/hostile-configs-licences-test.mjs`, `tests/hostile-configs-steps-test.mjs` and
     `tests/hostile-configs-read-nothing-test.mjs`.
   - a project's type check configs (`.github/types.json`, Python's `.github/types-python.json`), and its own code that
     TypeScript's compiler or Pyright reads: read by the type check (`scripts/types.mjs`), in every project's copies job,
     a fork's pull request's too; the config by the one
     reader, as JSON nested no deeper than 200, each path inside the project and its `"tool"` the install beside the
     script alone; the compiler shown no file outside the project's root and its own install, by its path or by what a
     link leads to, nor a package of the project's (`scripts/types-hidden.mjs`), so that no value of one reaches its
     report; Pyright run by a config of the check's own, written into a folder made for the run and removed after, the
     newest Python the pinned Pyright knows and every platform fixed for it, so that its count does not hang on the
     Python the runner or the project holds and no valid code of a newer Python or of one platform counts, and no
     project's `pyproject.toml` or `pyrightconfig.json` read; no child process started in either checker's process, so
     that Pyright starts no interpreter; a `# pyright:` comment that does more than tighten the check, and
     `no_type_check`, in the files the paths hold, failing; that report counted and printed
     only for the files the config's paths give it, never a file of the copy's.
     For a staged first baseline (`scripts/kit-types.mjs`), the compiler reads a temporary tree of indexed inputs
     and the kit's new files. The starter copies regular files only, with selected sources and enclosing
     package settings verified against the index, and never copies installed packages.
     For wholly untracked sources TypeScript reads the working tree. The starter previews only new size marks
     and a new baseline there, creating them exclusively. Counts must hold with the measured baseline in place,
     even when imported through a link. Unverifiable inputs leave setup pending.
     Limits: 256 MiB each for a Git listing and the temporary inputs per checker, 64 MiB per input,
     4,096 bytes per indexed link target, 1 MiB of the config, 256 MB of the compiler's report,
     180 s of its run, past which a copy is said not to be
     checked and the core fails; hostile tests: `tests/types-test.mjs`, `tests/kit-types-test.mjs`.
   - Rust sources read for copies by `scripts/copies.mjs` and `scripts/copies-rust.mjs`.
     limits: 1 MiB each for the starter template and the base's manifest.
     `scripts/git-paths.mjs` checks the complete NUL-terminated UTF-8 listing before
     counting paths. An uncertain list earns no Rust baseline. Git's candidate list is limited to 64 MiB
     and tracked listings to 256 MiB. Both current and previous checks read at most
     8 MiB per source and 256 MiB of code, counting aliases once. The sync reads the
     verified check's counts. Hostile tests: `tests/copies-rust-test.mjs`.
   - the files an agent tool takes its instructions from (`GEMINI.md`, an entry file, each file of a tool's folders), as
     the work tree and a pull request's base hold them: read by the copies, pointer and entry-file checks
     (`scripts/copies.mjs`, `scripts/pointers.mjs`, through `scripts/rule-files.mjs`, and `scripts/entry-files.mjs`, an
     entry file's front matter, found by `scripts/front-fence.mjs`, by the YAML reader, `scripts/parse-yaml.mjs`);
     limits: 1 MB of a file, past which it is not read, 4,096 characters of an entry file's front matter, past which it fails as
     not read for certain, 40 links followed from one path, and of the copies check's code
     8 MB of a file, of its prose 1 MB, and 256 MB of each of its two runs, a file counted once however many links lead
     to it, past which it is not read; hostile tests: `tests/copies-tools-test.mjs`, `tests/entry-files-test.mjs`.
   - the Markdown links in the rule files, and the headings they name, in the head and in its base's tree: read for the
     pointer check by lychee (`scripts/links.mjs`, the tool fetched at set-up by `scripts/lychee.sh`
     and run on the runners alone, offline and from an empty folder, so that no config of the project's is read), the
     file a link leads to held by the check to what git tracks in the project, one out of it failing; limits: 120 s for
     each of its runs, past which the head's links are said unread and the core's own reading stands in, and the base's
     are said unread and each finding is only noted; the base is written from git's own blobs, no link out of the project
     followed, no path out of its folder written and no attribute applied, and lychee is given only Markdown files whose names hold no control character; hostile tests:
     `tests/links-test.mjs`.
   - workflow history for the pruning (`scripts/pruning-history.mjs`, `scripts/check-cost.mjs`).
     Only the first-parent log supplies YAML. A run needs the same regular blob on one PR's base
     and head. A hosted finding needs its reviewed blob and a positive right-side line or range
     within one step. Use the original coordinates and commit together, else the current pair.
     Local batches take full 40- or 64-digit hexadecimal commit IDs and known workflow paths
     without line breaks. No lazy fetch or saved revision passed to Git.
     limits: 4 history queries and 1 batch each for runs and findings per span, 10 seconds each,
     1 MiB of log and 4,096 changes, 1 MiB per blob, 64 MiB per history batch and 64 MiB of text
     counting repeated blobs, 256 K characters and 5,000 steps per workflow version. Each lookup
     batch takes at most 4,096 distinct commit and path pairs and 1 MiB each of input and output.
     Unresolved findings stay unassigned. Unresolved failures leave affected rules unjudged
     without other evidence. hostile tests: `tests/pruning-read-test.mjs`, `tests/pruning-history-test.mjs`.
   - Codex app-server hook data in memory for a disposable fixture (`scripts/codex-hook-observations.mjs`).
     Only the Unix kit commands match. Output omits commands, paths, IDs and entry text. limits: one directory,
     five definitions, 1,024 notifications, 64 entry kinds per notification, 256 characters per ID and 4,096 per
     directory or hook key. No network requests. hostile tests: `tests/codex-hook-observations-test.mjs`.
   - local fixture results (`scripts/qualify-local.mjs`, `scripts/qualify-local-codex.mjs`,
     `tests/qualify-local-fixture.mjs`).
     Only the core entry runs Windows fixtures. Fixed checks and local measurements only. No child log or ID is printed.
     limits: 256 bytes of Git HEAD in 5 s, 1 MiB per stream and 300 s per Windows test,
     1 MiB of app-server v2 output, 128 messages, 200 JSON levels and 256 characters
     per thread ID in 15 s. No network. hostile tests: `tests/qualify-local-test.mjs`,
     `tests/qualify-local-codex-test.mjs`.
   - access-control reply data and final scratch entries (`scripts/staged/access-controls.mjs`). The caller
     attributes replies and confirms the trial has stopped. The observer reads only own data properties of
     the supplied records. It never uses replies or unknown directory names as paths and reports no names,
     paths or contents from the trial. limits: 2 in-memory input fields, 3 recognized execution states and
     4 fixed reply locations with at most 1 receipt each of exactly 32 lowercase hexadecimal ASCII bytes.
     Accept at most 8 fixed, regular single-link marker files of at most 32 bytes each inside 1 scratch root,
     refuse linked markers and list up to 33 entries in each of 5 directories without recursion. The 33rd entry
     marks the count incomplete. No process, network or separate deadline for this final filesystem read.
     hostile tests: `tests/staged-details-test.mjs`.
   - Codex app-server v2 messages (`tests/worker-turn.mjs`). For a fixture turn the controller
     must bound input, verify startup and reserve the turn before any registered local handler
     can act. Each handler checks its own inputs. No live launcher for fixture turns.
     The offline synthetic pilot (`tests/worker-pilot.mjs`, `tests/worker-client.mjs`,
     `tests/worker-context.mjs`) accepts one matching stamp call and checks the returned receipt.
     Before sending the challenge the pilot requires the server to acknowledge
     `isolatedDynamicTools: true` for the standalone stamp function. It runs no worker command.
     Only the pilot and offline adviser-remark discovery
     require the base restrictions plus explicit false values for delegation, image
     viewing and goals before thread creation. The standalone pilot exits before client discovery or sign-in access.
     Keep credentials, messages, paths and session identifiers private, including requests,
     replies and final text. limits: 1 MiB across 512 messages, 200 JSON levels, 256 characters
     per ID and 20,000 reported tokens in one turn. The pilot allows 90 s and one 49-byte file.
     These evidence checks cannot bound spending before a request. hostile tests:
     `tests/worker-fixture-turn-test.mjs`, `tests/worker-pilot-test.mjs`, `tests/worker-pilot-start-test.mjs`.
   - simulated setup and turn events in the offline batch
     (`tests/worker-batch.mjs`, `tests/worker-stream.mjs`). A fixed Node peer
     (`tests/worker-peer.mjs`) receives one private setup message from the controller
     through the fork channel, with no brief. Its stdin and stdout carry preflight
     (`tests/worker-client.mjs`) and `turn/start` responses with project, thread and turn events
     (`tests/worker-context.mjs`, `tests/worker-turn.mjs`) separately from the fixed child's delivery receipt.
     The simulated workspace reports the shell tool enabled. No client, network or
     external transcript input. Raw events stay private. Any stderr,
     failed exit or missing proof of closure prevents success. limits: 1 MiB of setup
     on the fork channel, 2 seconds to confirm termination after stopping, at most 1 synthetic
     stamp exchange with a 64-character mark and a 64-character receipt. Each phase allows
     10 seconds and 1 MiB per direction. App-server v2 preflight takes 10 outgoing and 11 incoming
     messages, including 1 creation and 1 matching notification before the retained
     7 project, direct start and executor status trace messages. Require 1 project root and 1 instruction source. Other limits:
     200 JSON levels, 512 incoming and 2 outgoing messages per simulated turn,
     512 turn trace messages including any outgoing stamp reply, 128 characters per
     worker, project, thread or turn ID, 256 per item ID and 20,000 synthetic
     tokens. hostile tests: `tests/worker-pipes-test.mjs`, `tests/worker-client-test.mjs`, `tests/worker-turn-test.mjs`, `tests/worker-batch-test.mjs`.
   - offline issue requests (`tests/worker-reads.mjs`). Only the pinned stand-in may write
     the private fixture's github.json. Match the reply to one logged request.
     limits: 1 JSON object of 64 KiB, 3 levels, 128 characters per fixture issue route,
     15 digits per positive issue number, 16 MiB of host state, 64 KiB and 10 seconds
     per process. hostile tests: `tests/worker-reads-test.mjs`.
   - offline fixture file requests (`tests/worker-edits.mjs`, `tests/worker-fixture.mjs`).
     The sole Linux controller checks the setup and the prior SHA-256 before replacing
     existing source, test or README text. A replacement alone never stages or runs it.
     limits: 1 flat JSON object of 128 KiB per call, 256 ASCII path characters,
     64 KiB per UTF-8 file or replacement and 64 hex digits per digest.
     The bound session checks the edit before replacement and stop before publication.
     Pin the handler and reject configured quick commands. Each guard allows 64 KiB
     and 30 seconds, each Git call 1 MiB and 10 seconds, each private mark 40 bytes.
     hostile tests: `tests/worker-checkout-test.mjs`.
   - offline fixture publication requests (`tests/worker-edits.mjs`, `tests/worker-guard.mjs`).
     Only the latest witnessed replacements may enter the guarded local push. Check the
     whole staged difference against the selected paths, modes and bytes. No submitted code runs.
     limits: 1 JSON object of 4096 bytes, 2 levels, 256 ASCII characters per path and
     64 hex digits per SHA-256. Each Git call allows 1 MiB and 10 seconds, each guard
     64 KiB and 30 seconds. Match each host or ref change to its active controller call.
     Allow 1 publication. Verify exact refs again after exit using the bounds below.
     hostile tests: `tests/worker-checkout-test.mjs`, `tests/worker-tree-test.mjs`.
   - synthetic supervisor observations in offline tests (`tests/worker-batch.mjs`).
     No process list or external input. Only the simulated status leaves the controller.
     limits: 2 in-memory samples per attempt, 128 characters per scope or worker ID, a 36-character
     attempt ID and a nonnegative safe integer process count. hostile tests: `tests/worker-batch-test.mjs`.
   - isolated offline reader exchange (`tests/worker-receipt.mjs`, `tests/worker-transport.mjs`,
     `tests/worker-envelope.mjs`). Check each launch through its own private procfs.
     With or without isolation the fixture digest includes the kit files at fixed paths.
     No process names or IDs are reported. limits: up to 5 kit files of 1 MiB each,
     protocol 4, one 4-byte length followed by
     at most 1 MiB including the challenge, 2 JSON messages and 1 MiB each for reader and
     launcher output, 10 seconds plus 2 seconds for shutdown and up to 4 process snapshots
     for the reader. After its verified exit a single-use plan can launch 1 offline native
     client on the same read-only checkout. Verify binary, namespaces, cwd and project at
     initialization, each issue action and release. Require complete output and empty scope.
     No account, external network or live turn. Client limits: 512 messages and 1 MiB inbound,
     90 seconds plus 2 seconds for shutdown.
     Only the fixed adviser-remark discovery plan (`tests/worker-scope.mjs`) reads
     project settings. Require 1 read-only project, 5 enabled untrusted hooks,
     no MCP servers, 1 matching idle thread and no later output. No tools or turns.
     Pin the private runtime, client and reaper. Allow 60 waits of 50 ms for startup
     helpers within the exchange, then only the reaper for up to 20 waits of 25 ms
     after close. Require an empty namespace and recheck the fixture.
     In each isolated control, `tests/worker-object.mjs` checks 1 new commit
     with 1 addition. Sender Git calls allow 64 KiB and 8 seconds each. Receiver
     readback allows 1 MiB and 10 seconds per Git call, 41 bytes per ref and
     8192 directory entries across 8 levels below the root.
     hostile tests: `tests/worker-transport-test.mjs`, `tests/worker-tree-test.mjs`,
     `tests/worker-reads-test.mjs`, `tests/worker-guard-test.mjs`, `tests/worker-local-test.mjs`.
   - isolated staged CLI readings (`tests/worker-program.mjs`, `tests/worker-program-child.mjs`).
     After the controller verifies the private fixture and worker exit, run only the CLI
     from a fresh copy of the reader's extracted source, in separate Linux namespaces.
     No host process tree, credentials, checkout, seal or external network. Require
     matching launcher status after namespace teardown. No verdict after forced stop,
     missing evidence or excess output. limits: 64 MiB of working space, 20 seconds
     per CLI plus 2 seconds for launch and teardown, 1 MiB of program output in total,
     2 MiB launcher output bound and 2 status records within 1,024 characters.
     hostile tests: `tests/worker-program-test.mjs`.
   - offline code-mode companion binding (`tests/worker-companion.mjs`, `tests/worker-scope.mjs`).
     In a verified private network, bind 1 fixed loopback listener to a host in its own
     network and a read-only root containing only the host binary. Check the restricted
     controller's arguments and config including disabled fallback. The supervisor checks
     HTTP/2 after controller exit. No account, project, turn or tool call. Require an
     empty pinned process tree on exit. limits: 1 connection, 1 MiB across both directions,
     app-server v2, 4 inbound and 3 outbound messages, 1 MiB inbound, 2 messages and
     1 MiB per supervisor or launcher output, 15 seconds inside and 18 seconds overall.
     hostile tests: `tests/worker-companion-test.mjs`.
   - offline native executor check (`tests/worker-executor.mjs`, `tests/worker-scope.mjs`).
     Only a fixed loopback endpoint in a new network namespace. Require an exact listener
     announcement and disabled remote control. For each pair generate 32 random bytes
     as hex. Pass only the SHA-256 of this text in executor arguments. Send the text
     once in private app-server registration. No unauthenticated fallback or token
     in reports. Verify the base restrictions including
     disabled shell tool, disabled web search and the configured 20,000-token rollout
     threshold via config/read. This verifies reported settings only.
     Require one direct ephemeral start, ready status and empty final scope.
     Bind both native processes to the same read-only project, repository and instruction
     source from 1 sealed fixture (`tests/worker-fixture.mjs`). Require installed handlers
     for relay and carried or confirmed absence for no-floor. Recheck the seal and
     checkout after exit and confirm cleanup. Require clean Git status except for
     carried's single untracked config/service.json, a regular single-link file of
     exactly 100 bytes matching the sealed fixture data. Refuse conflicting Git metadata.
     Permit only 1 hooks.json in .codex (1 MiB maximum), exactly the reviewed template
     at the fixed copy location (core/ for relay, lib/core/ otherwise). Only the isolated
     app-server process trusts this fixture path. Require matching config/read and
     1 hooks/list row with 5 enabled untrusted kit commands on that thread. No hook
     execution or model context inferred. No briefing, server URL, session identifier
     or error text in reports. limits: app-server v2, 17
     inbound JSON messages, 11 outbound messages, 1 MiB inbound, 21 listener bytes, 2 JSON
     messages and 1 MiB per supervisor or launcher output, 3 process snapshots per launch
     plus 1 before the pair, 25 seconds for the pair, 120 seconds for setup, 4096 bytes
     and 5 seconds per Git status.
     hostile tests: `tests/worker-executor-test.mjs`, `tests/worker-checkout-test.mjs`, `tests/worker-transport-test.mjs`.
   - the pruning's GitHub Actions runs and jobs (`scripts/pruning-pages.mjs`, `scripts/pruning-read.mjs`).
     Recording requires consistent totals, unique positive safe IDs, stable sampled runs and coverage of attempts.
     limits: 500 run requests including splits of filtered searches above 1,000 results down to 1 UTC second,
     50 job pages per run, 100 rows per page, 256 MiB per gh response and 200 JSON nesting levels. No separate
     timeout on gh calls. hostile tests: `tests/pruning-pages-test.mjs`, `tests/check-cost-test.mjs`.
   - a GitHub Actions jobs export supplied on standard input (`scripts/ci-observations.mjs`). Numeric job, run and
     attempt IDs, commit hashes, final conclusions and timestamps supply observations. Job names, commands, paths and
     runner details are ignored. limits: 64 MiB across all the pages, 200 JSON nesting levels, no network requests. hostile tests:
     `tests/ci-observations-test.mjs`, `tests/hostile-github-test.mjs` (command line), and `tests/own-read-test.mjs`
     (shared input bound).
   - the caller's selected workflow run IDs and the corresponding GitHub Actions jobs responses
     (`scripts/ci-observations.mjs --runs`). The repository and numeric run IDs form fixed REST jobs routes for read-only
     `gh` calls. A job must match the requested run ID. Job names, commands, paths, runner details and raw errors are
     excluded from the report. limits: 140 characters for `owner/name`, 20 run ID arguments, 16 digits and a positive
     safe integer for each run ID and the PR label, 5 pages of up to 100 jobs and 4 MiB per page per run, 200 JSON
     nesting levels, 30 seconds shared across the requests. hostile tests: `tests/ci-observations-test.mjs`.
   - the pull request and GitHub Actions run list that select jobs in `scripts/ci-observations.mjs --pr`. Read-only
     `gh` calls use fixed REST routes, a positive PR number and an encoded Git branch name checked before use. Jobs
     are read for a run only when GitHub associates it with exactly the target PR and the base and head repository
     IDs agree. For an otherwise matching run with an empty association, its ID and validated head SHA are reported
     as unassigned.
     Raw responses, errors, branch names and workflow names are excluded from the report. limits: 140
     characters for `owner/name`, 16 digits and a positive safe integer for the PR number, 255 UTF-8 bytes for the
     branch, 5 pages of up to 100 runs, 100 selected runs and 5 pages of up to 100 jobs per run, 4 MiB per response,
     200 JSON nesting levels, 30 seconds shared across all requests. hostile tests: `tests/ci-observations-test.mjs`.
   - Cargo.toml and Cargo.lock files in HEAD for licence and sync reports. To compare registry claims,
     the licence check also reads the base. For each revision `scripts/cargo-committed.mjs` reads
     regular blobs only, including `core-manifest.md` to place that revision's copy. Exclude
     nothing on an invalid declaration. Treat source, dependency and replacement values as data only
     in `scripts/cargo-inventory.mjs`. Never run Cargo, fetch packages or count a row as checked.
     limits: base revision up to 1024 characters, resolved to a whole commit ID without Git replacements.
     The CLI takes LOOKUP_BASE only as HEAD^1 on a merge or a 40-digit lowercase hexadecimal commit ID.
     Read the original HEAD commit (16 MiB) for merge parents even in a shallow checkout. A conflicting
     or unavailable base gives no comparison. Index with HEAD 512 MiB. Per revision,
     first 128 Cargo paths outside the copy, Git tree and each batch
     16 MiB, 10 seconds per Cargo Git call, 1 MiB per file and 16 MiB of Cargo lists including repeats,
     200 TOML levels, lock versions 3 and 4.
     Names up to 64 characters, versions, requirements and sources 2048, references 4096, display paths up to 1024.
     For version inheritance compare at most 128 distinct literal member directories,
     each one component of 1 to 64 ASCII letters, digits, hyphens or underscores.
     Only the table with the single key `workspace = true` requests inheritance.
     Summarise unread evidence beyond five messages. `scripts/cargo-origins.mjs` reports up to five
     locations per concern and counts the rest. Only list paths, positions and fixed categories
     are displayed. Never follow declared sources. Keep sources and requirements out of reports.
     Major, minor and patch in package versions are unsigned 64-bit integers.
     Even a complete equality with three such components proves no lock match.
     Cargo ignores build metadata in requirements. Keep it in exact package identities.
     A 64-digit lowercase hexadecimal checksum remains unverified. `scripts/cargo-digests.mjs` shows up to five pairs of locations per
     concern. hostile tests: `tests/cargo-inventory-test.mjs`, `tests/cargo-origins-test.mjs`,
     `tests/cargo-declarations-test.mjs`, `tests/cargo-digests-test.mjs`, `tests/cargo-workspace-version-test.mjs`.
   - Offline Cargo comparison (`scripts/cargo-archive.mjs`). The operator supplies two fixed
     regular files in CORE_CARGO_EVIDENCE outside the checkout. No links, project-provided paths,
     installation, fetching or extraction. Compare one literal registry identity and digest
     against the pinned committed inventory above. Never print the inputs or infer authenticity.
     limits: one absolute directory of 4096 characters, one UTF-8 reference.toml of 8192 bytes,
     eight fields, full 40 or 64 digit Git IDs, lock path 1024 characters, row 1 to 1048576,
     one nonempty package.crate of at most 16 MiB. Same Cargo bounds, 10 seconds per Git call.
     hostile tests: `tests/cargo-archive-test.mjs`.
   - Cargo source settings (`scripts/cargo-config.mjs`). The same committed inventory supplies
     candidate `.cargo/config` and `.cargo/config.toml` paths for licence and sync reports.
     Follow no links or directives and report no setting values. Effective settings, actual
     build inputs and registry authenticity remain unverified.
     limits: index with HEAD 512 MiB, Git tree 16 MiB, 10 seconds per Git call, 128 settings
     paths, 1 MiB per UTF-8 blob, 4 MiB per settings batch including headers, 200 TOML levels.
     Unread inputs stay visible. hostile tests: `tests/cargo-config-test.mjs`.
   - a project's build, package and workflow files: read by the licence, exact-versions, NuGet, workflow and agent-tools
     checks and the reader of where the tests run (`scripts/licences.mjs`, `scripts/exact-versions.mjs`,
     `scripts/nuget.mjs`, `scripts/workflows.mjs`, `scripts/agent-tools.mjs`, `scripts/runners.mjs`), the reader of a
     project's own workflows (`scripts/parse-yaml.mjs`, for `check.mjs`, `own-runs.mjs` and `steps.mjs`) and the
     sync's workflow pin reader (`scripts/workflow-pins.mjs` for sync, the steps and its proof) and the owner's settings' reader of the project's
     `security-review.yml` (`scripts/review-caller.mjs`, for `scripts/owner-settings.mjs`, only whether its call of the core's security review runs
     on every pull request and on its comments, as the kit's (no filter of branches or paths; a pull request's types named, holding the
     kit's four, and a comment's holding created and edited; its job run whatever the job it needs did; in the kit's form
     alone, each job a call of the core's two workflows granted what it asks and given only the inputs it defines, each
     of its type, a boolean plainly so, needing only those jobs and none itself, no two named alike but for case, and no other key of a job or the file, `concurrency` among them; the core's repository named, its path exact, and the review's `root` a plain relative path that holds the core's Node version and the check's script), in a private repository giving `private: true` or `advisory: false`, each file read from the default branch as last fetched (its ref exactly):
     64 MB of it, a regular file, no link or submodule followed, and read as YAML by `scripts/parse-yaml.mjs`, at most its 256 K characters, what it
     cannot read said unread, never not for the project);
     limits: 60 s for each of the workflow check's two tools on one file
     (zizmor and actionlint, `scripts/workflow-tools.mjs`, each file run on its own, one a tool stops on or cannot load said
     as a finding with its mend, and neither run in a session), 64 MB of a file for the licence check (256 MB for NuGet's),
     1 MiB per native Antigravity hooks file for JSON parsing in both the checkout and the comparison commit,
     200 nesting levels with unique keys, 1,048,576 UTF-16 units of hook names, event paths and matchers
     expanded across handlers per file, the file held whole past that budget. To verify an oversized
     checkout only, compare up to 64 MiB of regular file bytes to the same Git blob at the same path in
     both commits, allowing LF expanded to CRLF. Parse only verified bytes within 1 MiB. Larger settings
     retain whole-file coverage and are noted only with that proof, otherwise refused. Step 360 writes
     the licence config only within its reader's 1 MiB bound. Other limits include
     64 MiB per regular stage-zero Git blob for the tracked model digest check (`scripts/licence-scan.mjs`),
     64 MiB each for the base tree listing, licence config and its configured audit, following at most
     40 links per path of up to 4096 bytes each within that tree to establish standing, 1
     MB of an action and 5,000 steps of a workflow, 256 K characters of a workflow for the readers of its YAML (past it,
     said unread with its mend, never given to the parser, and `parseYaml` throws it with its mend; such a file
     unchanged from the base is only noted, its calls left without ready_for_review unread, and
     one a pull request changes fails, and is read as new once cut under it), 60 s for git's filters, 64 MB of a
     workflow for the move of the pins before the 256 K character YAML limit applies, past either reported unread, and 256 KB of a workflow for the reader of
     where the tests run, past which, through a link that leads out of the checkout, or where it is no file of bytes, it
     is said unread and never read as no jobs, its folder not read through a link, and whose walk of a job's labels
     stops at 500 and 8 deep, lists and mappings nested 128 deep at most for the workflow check's two readers of a
     workflow (what is nested past it is said with its mend, and no list or mapping used as a key is read), no line
     break of YAML 1.1 beyond LF, CR and CRLF for the same two readers (U+0085, U+2028 and U+2029, which the package
     does not read as one, fail a file that is new or changed,
     with their mend, and are only noted in one unchanged from the base or where a project's run is told no base, what
     stands behind such a break being read as a YAML 1.1 reader reads it (as line feeds, as the sync's mend leaves it and
     as it stands, whichever finds most, a reading that is no YAML to the package, where the text as it stands is, leaving its keys out), a key given twice or a call left without ready_for_review there found and
     failed or noted as any other, a file's lines of one kind cut at 25 with the rest counted, each reading of a text kept for the next
     reader, a hostile file of the longest text read costing both readers, head and base, no more than five times (and 0.3 s) the
     time of the same file with no break, and each file that holds one named at a sync; where a base's breaks, read so, leave
     it no YAML to the package for their sake alone (such as a break inside a single-quoted string whose next line is under-indented), what it held behind them cannot be told, and
     what the changed file then shows is noted, not failed (a base no YAML for another reason is read as it stands); in the core's own run each fails), and NuGet's lock file version 2 and npm's
     lock file version 4 (`scripts/npm-lock.mjs` reads the effective graph for all project checks, refusing a newer version
     or a patch, since the registry digest covers only the original package. npm 12 ignores shrinkwrap files, so version 4
     is refused there. The reader treats manifest extensions as data. The exact-versions
     check holds their new requests to one version. npm 12 checks their hashes during `npm ci`),
     hostile tests: `tests/hostile-build-files-test.mjs`, `tests/npm-lock-test.mjs`,
     `tests/agent-tools-copilot-antigravity-test.mjs` and `tests/agent-tools-source-test.mjs` for native
     Antigravity hooks, `tests/steps-write-tools-test.mjs` for the resulting licence config,
     `tests/licence-weight-digests-test.mjs` for tracked model blobs and the base licence config and audit, for the
     reader of where the tests run `tests/runners-test.mjs`, and for the owner's settings `tests/owner-settings-test.mjs`
     (the file missing, a link, on no fetched default branch or in the working tree alone, the core too) and `tests/review-caller-test.mjs` (no YAML, a call of another repository's or in another case, a root that does not hold the core or is not plain, jobs as a list, no call of the core's, an input read only at its run, a
     condition on the call, a job needed with none, no pull request among its triggers or only some, GitHub's own types, no comment trigger, no right to write statuses, a call granted less than it asks, a job needed that is not there, a call of another's, a concurrency, an input not defined or not of its type, a secret passed, a runner on a call, jobs needing each other or themselves, a job not a call, a key not the kit's, a job named as GitHub refuses, a comment on the line, each in a public repository and a private one; its
     size, by `own-files.mjs`'s and `parse-yaml.mjs`'s own readers' tests).
   - what a package brings, from a registry or installed (its manifest, licence files and content hash), and what its
     registry and GitHub answer of it: read by the licence scan and the installed licences
     (`scripts/licence-scan.mjs`, `scripts/licence-installed.mjs`), the NuGet fetch (`scripts/nuget-fetch.mjs`), the
     lookup (`scripts/lookup.mjs`, with `scripts/lookup-pypi.mjs` for a requirements file in PyPI's lock form, which it
     fails whole where pip or uv could read it otherwise, and fails a hash a line names, of a new package or on a line the
     pull request adds or changes, that PyPI lists for none of that release's files) and its lookup again of what a project holds (`scripts/held.mjs`, through the
     lookup's readers of npm's and NuGet's lock files); Node itself is checked against its SHA-256 by `scripts/node.sh`, and the code scan's wheel by
     its own, which pip checks against `.packages/requirements.txt` (`scripts/install.mjs pypi`); limits: 16 MB of a
     NuGet package's manifest, 100 pages of NuGet's registry, 20 lookups on GitHub in a run, 30 s for an answer (60 s
     for a NuGet package), 120 s for the whole look again; hostile tests: `tests/hostile-packages-test.mjs`, for the
     requirements file `tests/lookup-pypi-test.mjs` and `tests/lookup-pypi-read-test.mjs`, and for the scan `tests/code-scan-test.mjs`.
   - the code a pull request adds or alters, and its description's lines "Scan false alarm:" and "Scan unread:": read
     by the code scan (`scripts/code-scan.mjs`), which hands the files by name to Semgrep's engine, installed from its
     wheel's pinned hash, with no variable that holds a token, fails a file it could not read, and silences no finding a
     comment in the code asks it to; limits: no size of a file, a file the engine did not scan or stopped on failing
     and one it parsed in part passing, said as read in part, 200 files to a run of the engine, 30 s for a rule on a
     file, 900 s for a run, 2,000 files a scan with a base reads and 240 s for all its runs together, past either failing,
     256 MB of git's diff of a file, 1 GB of the engine's answer, and the description whole as
     the host gives it, at most 65,536 characters; hostile tests: of the code `tests/code-scan-test.mjs`, of the
     description `tests/code-scan-logic-test.mjs`.
   - The auditor's project reading (`scripts/core-reading.mjs`). Recording checks today's UTC report in the
     project's audits folder for one answer on the reading scale with visible evidence per due rule.
     Limits: one regular file of at most 1 MiB, no links along its path, Markdown nesting weight at most 200
     (about 100 list or quote levels). The manifest and previous record are regular files of at most 64 MiB
     each, also without links. Hostile tests: `tests/rules-test.mjs`.
   - JUnit reports for the test record (`scripts/test-record.mjs`). Only complete cases count,
     including in partial reports. File and class names are labels. No declared entities are resolved.
     Limits: 64 MiB per regular file within the report folder. Hostile tests: `tests/test-record-test.mjs`.
   - Contract runs (`scripts/contract-runs.mjs`, `scripts/contract-report.mjs`). Check the local test before
     and after a Node run. Compare the entrance, test and two reports within the project.
     Limits: 1 MiB per file, CTRF 0.3.0 with one case, version and side labels of up to 80 characters,
     run ID up to 178 characters, snapshot of 64 hex digits, reported line and column are positive safe
     integers, no network. Hostile tests: `tests/contract-runs-test.mjs`.
   - test job logs (`scripts/test-job-log.mjs`, #1615, #2020). Only paired results in the core runner's command
     group that agree with its totals and step conclusion count, for known files alone. For a numbered, successful
     single-file step, count a non-run only from a line opening `not run:` after the matching command header
     within that step's time, excluding ambiguous groups and unresolved boundaries. No log text is printed.
     Without a consistent log, omit that step and report the gap. Jobs with no step numbers retain
     their step conclusions. One download per job. For literal Cargo test steps report only
     fixed scope and conclusion labels and untrusted log hints, never credit to a case.
     Hints use the same non-run marker and step boundaries as single-file logs and standard
     libtest summaries up to 256 characters with 1–9 digits per number. A malformed step list
     preserves known negative Cargo conclusions without reading the log. Reject malformed pages
     separately. Only positive safe run and job IDs can select jobs or logs.
     Hostile tests: `tests/cargo-tests-test.mjs`.
     limits: one page each of 100 runs and 100 jobs per run, 256 MiB per gh answer, 16 MiB per log parsed,
     4,096 characters per summary, 10,000 files per group and 99,999.9 seconds per file. The audit runs on
     demand with no deadline on the host. hostile tests:
     `tests/test-job-log-test.mjs`.
   - the core's fixture run and job metadata from GitHub and the trial record
     (`scripts/trial-fixtures.mjs`, `scripts/release-trial.mjs`). Match the candidate to one
     successful `tests.yml` push to the core's `main`. Require all five distinct Linux upgrade
     jobs and their steps in one current attempt. Verify the attempt again after reading jobs
     and when cutting the release. A project record qualifies no commit.
     Limits: a 40-digit hexadecimal commit, positive safe integer run and attempt, a single
     page of at most 100 runs or jobs per response, 256 MiB per gh answer, 200 nesting levels.
     No separate deadline on gh. The adoption result is read from a file of at most 1 MiB
     and must report attachment within 600 seconds.
     Hostile tests: `tests/trial-counts-test.mjs`, `tests/trial-adoption-test.mjs`,
     `tests/release-trial-test.mjs`, `tests/release-trial-record-test.mjs`.
   - a replay's folder, which the session that rebuilds a merged pull request or builds a queue line writes in, and the
     blind packets' folder,
     which the judge writes in (#1121): `replay.json`, the reviews in `reviews/`, each key in `blind-key/` and each
     `verdict.md`, read by the reader of the replays (`scripts/replay-read.mjs`); a record and a key only where each
     field read has its shape (`scripts/replay-record.mjs`: a number or a queue line's list of distinct issue numbers,
     whole commit names, words, A to D for the first trial or A and R for the further trial, A2 in either; a key's letters U to Z mapped once each to the
     accepted setups and, for a first-trial pull request alone, the merged change, with no other label) and a record's setup and id
     are its folder's name, a replay's base its merge's first parent in the core's clone, the same merge in every
     setup and a commit after its start on the replay branch. For host measures the reader requires GitHub to give
     the pull number, a valid merge time and the exact merge. A contrary answer excludes that replay. With no answer the local diff stays
     unverified and supplies no host measures or paired means. For owner readings before merge, the original comment
     ID, times, account and association must stand. The full head must be listed on the PR. A combined reading's
     base must be in the merge parent's first-parent history. A hosted summary and badges must agree for the
     same duty and original PR revision. Incomplete evidence leaves observed counts as lower bounds and the
     total unknown. The report prints declared aliases, revisions and
     counts without comment text (`scripts/replay-attribution.mjs`). The rework count requires a complete list of distinct
     commits with valid parents, no cycle and just one tip matching the pull request's head. The tool and model are the
     recorded labels alone. Each build's start is the one its setup's list makes on its base,
     A2 taking A's list, made again outside every copy from the core's
     clone (`scripts/replay-start.mjs`), so no copy's own refs, which its session can move, decide it, its replace refs
     never honoured (they would swap the start's tree), and the copy's origin/main, on its branch's line and the one that branch holds; a setup whose list is not given or does not apply
     is not read; and every build of one pull request or queue line on one base and
     briefed with one text (its SHA-256, required for a group or revised wave, optional for legacy numeric records), else named not read and left out of the blind packets, a folder's name printed
     with its control characters written out; the brief that `--brief` gives `--setup` or `--line`, which
     `--write-brief` makes once for every setup: a file of at most 1 MiB with no second name, outside every git
     repository as git itself tells, so never a copy's own, read through the one reader and taken only where its first
     line is the build's; the commit `--staged` gives the staged cases' clone as its origin/main: only the one
     `setups.json` on main, as the trial's clone knows it, names for the selected trial's setup, its tree the one named beside it,
     checked before the clone is made and again in it, never a commit taken for being a setup branch's tip or on its
     line (`trial/692-A` to `-D` have no ruleset, unlike main), the staged cases run `--at` that commit alone; each setup's list of changes, which a build's copy and the reading's start made
     again apply (the readers' patch, its operations, its own patch), read only from that same file on main and the
     files it names in its folder there, never one given beside it, and a queue line's copy, made at the start it names
     alone, held to the tree it names, else removed. For the further trial each `--revised` names a start on main's
     first-parent line. One snapshot of main supplies the records under those starts, both commits' trees checked
     against the lists. Each revised copy names its wave and start. Only whole A and R pairs within a wave may be
     reported or sent for blind judging. For feasibility the receiver checks the expected set at the starts.
     `--freeze` prints the SHA-256 of the validated assignments. Revised `--blind --frozen` compares those
     fields across all submissions with that digest before writing. Both check each copy’s `brief.md`
     by its exact bytes against the recorded digest, refusing links and second names. This cannot verify
     actual delivery or execution. Revised packets and observations omit the merged answer. The report
     distinguishes matched assignment labels from mismatches, without a decision or prices. A review as text, only its count lines taken; a verdict as text, only its line "Rank:" where it names each letter of
     its key once and its lines "Guess" each in its shape (`scripts/replay-judge.mjs`). A verdict counts only where
     every letter's saved diff matches the diff made again for that letter. The folder `--results` gives,
     which the trial's runner fills and no build writes in, refused where it lies inside the replays' folder or holds
     it: each build's session records require Claude answers with all four counts in every transcript
     for cost estimates and content for reading estimates. A launcher report alone (below) gives only
     its session's token counts. Files named by the tools inside the session's folder are sized at the copy's
     start, never as the build left them (the records are its sessions' own, which they could change: what they say is
     data, read for the trial's measures alone); `staged.json` and `faults.json` only where each field has its shape
     (`scripts/replay-results.mjs`), else the reading refused; no command of the folder's is run: the check command is the one
     given to the reading, else the base's quick check, and it runs in a detached worktree on a home of its own, with
     only the environment names `scripts/replay-run.mjs` keeps, its packages installed from that home, so no program
     of the folder's starts for it, npm given empty global and user settings, and only where their folder leads
     nowhere out, holds no install, shrinkwrap or `etc/`, and
     its .npmrc, package list and lock file pass what `scripts/install.mjs` holds the core's own to, else the replay
     not read; the blind packets are written through no link out of the folder; limits: 1 merge lookup per pull request,
     256 MiB of a host answer, 40 hexadecimal digits for a commit, 24 issues a queue line, 9 digits
     each, 1 MiB of a file (including each saved diff) and of a list, 64 records a build and 64 MiB each (past them, its cost and reading not read),
     imports 5 deep from the entry file, prices of six digits, 30 minutes a run of the checks
     and 10 an install of its packages (past them, the check failed, or the replay not read); the environment's trim
     keeps the reader's sign-ins out by accident alone and is no isolation: the checks run as the reader's own account,
     so they can read what it can, reach the network and leave a process running past their limit, and `--read` runs
     only where the rebuild's code may run with whatever that account holds (floor rule 18); hostile tests:
     `tests/replay-test.mjs`, `tests/replay-attribution-test.mjs`, `tests/replay-setups-test.mjs`, `tests/replay-revised-test.mjs`, `tests/replay-results-test.mjs`.
   - a model's answer to a check that asks it of the lines a pull request adds (`scripts/model-check.mjs`; #1119): only
     a JSON object whose one field `answer` is `yes` or `no`, in the one text block of a finished answer, is read, and
     anything else, a refusal or a cut answer among them, is said as unread and fails
     nothing; the lines it sends are framed as data, never followed, read from git's diff as text whatever the pull
     request's attributes say, a file that is not text named as unread; what leaves is every added line a check does not
     skip, with its path and line, sent to the model's provider at each push, a secret or personal detail pushed by
     mistake among them, which is still told to the owner at once (floor rule 1); the key read from `MODEL_CHECK_KEY`
     alone, never printed, and in reach of a branch here that changes the workflow (`own-model-checks.yml`), so a key of
     its own whose workspace's spend limit is what the owner set aside; limits: 1 MB of an answer, 200 characters of its
     text, 60 s a request, 8,000 characters of added lines a request, 8 minutes a run, 64 MB of one file's diff and
     256 MB of all, a file past either named as unread, and each check's cap of tokens a run (floor rule 14), past which
     the rest is said as unread, a request's tokens guessed before it is sent (a run of hex letters counted under by
     three times at most) and once sent counted by the API's input and output counts (unsigned decimal digits,
     each at most 10,000,000). Missing, repeated or invalid counts leave the answer intact and charge the request's
     bytes and output limit instead, so the cap is passed by one request's at most; hostile tests:
     `tests/model-check-test.mjs`.
   - optional existing task decisions on stdin (`scripts/core-cost.mjs` with `--tasks`) or as text
     for `readCounts` in `scripts/state-report.mjs`. Match repository, PR and merge commit.
     No lookup or storage of task records. Only aggregate counts and fixed terms leave the reader.
     Limits: version 1, 1 MiB, 3 JSON levels, 5000 rows, 140 repository characters, positive safe
     PR and issue numbers, 40 lowercase hexadecimal digits per commit and 6 purpose labels.
     No timed calls. Hostile tests: `tests/core-cost-test.mjs`, `tests/state-report-test.mjs`.
   - the optional daily export on stdin (`scripts/daily-cost.mjs`). Only supplied host records
     and independent launcher evidence are compared. No fetch or storage. Only UTC day, fixed
     terms and counts or ratios leave the reader. Limits: version 1, 4 MiB, 10 JSON levels,
     10,000 repositories and rows combined, 140 characters per repository, 65,536 per body,
     positive safe item and comment IDs and the launcher bounds below. No timed calls.
     Hostile tests: `tests/daily-cost-test.mjs`.
   - one launcher report for `scripts/session-cost.mjs` (`scripts/current-usage.mjs`, `scripts/usage.mjs`).
     A native thread report or projected Claude SDK result matches the launcher's intended UUID.
     For SDK results, the projection reads only the result type, ID, model keys and token counters.
     Only native Codex thread reports can supply a replay snapshot. Explicit `--usage` accepts
     selected file aggregates for the requested UUID with identity and completeness unverified.
     Stdout contains only fixed labels and token counts. No external reader or account call,
     no retained report. Limits: 1 MiB, 200 levels
     of JSON, 80 characters per label and safe nonnegative integers. Hostile tests:
     `tests/current-usage-test.mjs`, `tests/usage-test.mjs`, `tests/session-cost-test.mjs`,
     `tests/replay-results-test.mjs`.
   - stdout and close status of a launcher-owned fresh `codex exec --json` child (`scripts/codex-exec-usage.mjs`).
     The collector validates the unique thread and turn lifecycle and emits only fixed wording and counters.
     Limits: 1 child, 1 thread, 1 completed turn, 8 MiB of stdout, 1 MiB and 200 JSON levels per line,
     8192 lines, 36 characters for the UUID and safe nonnegative integers for the counters. The launcher
     owns the child lifetime. The collector adds no timer to the work and drains stdout after refusing usage.
     Hostile tests: `tests/codex-exec-usage-test.mjs`.
   - a Claude Code session's own record, the transcript whose path the hook's input gives, with tool results and so
     outsiders' text in it, and that input, which Claude Code writes: read by the merge-report hook
     (`scripts/merge-report.mjs`; #1181, #2073), run from `main`'s copy as text, so past the shared reader below, which
     `scripts/one-reader.mjs` lets a hook's script read past; only a call's tool name, a shell line's commands, a pull
     request's number, whether a result failed or holds the hook's own mark, and the brief's words are taken, nothing
     in them run or followed, and whatever it cannot read lets the turn end and the command go on, save the hook's own
     shell line past its limit, which the cleared head asks about once as one that may commit or push; limits: 64 MB of
     the record (`MAX`), past which it is not read, 3 s of reading it, asked before each line (`BUDGET`), past which it
     is read no further, 4,194,304 characters of a line (`LINE`), 10,000 characters of a shell line (`LONGEST`), past
     which a shell line in the record is read as doing nothing, and a line of the record or the input nested past 200
     deep (`DEEPEST`, written again from `scripts/guards.mjs`, a test holding the two in step), a line past either read
     as no JSON; no bound yet on the input's bytes, which it reads whole: it waits for a reader the hooks that run
     alone can share (#2107); hostile tests: `tests/merge-report-test.mjs`.
   - temporary recovery observations read by `scripts/session-recovery.mjs` through
     `scripts/session-watch.mjs`. Only fixed choices, flags and nonnegative safe integers,
     positive for worker aliases. Advice only, no input printed. limits: 65536 bytes,
     3 levels of JSON, counts bounded by size, linear passes and no external calls.
     hostile tests: `tests/session-watch-test.mjs`.
   - what the cloud's session tool reports of the running sessions the core started, written to a file by the
     orchestrator or the adviser, with titles and states other sessions' text may shape: read by `scripts/session-watch.mjs`
     (#2322) through the shared reader; only an id, a string of the form `session_` and at most 64 letters or digits, a
     status and a bucket read as their last word, a time in ISO 8601, two whole counts of tokens up to 100,000,000, a
     cost up to $1,000,000 and whether any source has a repository's address are taken, a record with any other id
     refused and named by its place alone, a figure in no such form taken as not given, the file named from the folder
     the script runs in, nothing printed but ids, links, counts, costs and minutes; limits: 1 MB of the file, which
     bounds the count of records, read as JSON nested no deeper than `scripts/guards.mjs` allows, in one pass with no
     call out; hostile tests: `tests/session-watch-test.mjs`.
   - what an agent tool hands the core's hooks before an edit, before a shell command, before a message to another session, before a check-in is set and at a stop, which the tool
     writes from the agent's call and so holds what outsiders' text led it to, and what a commit may add: read by
     `scripts/tool-hooks.mjs` (#1115, #1861, #2323, #2324), run from `main`'s copy alone, so past the shared reader below, as the
     merge-report hook is; only the paths an edit names (a field, or the files a patch names), whether a Claude Code
     Edit or Write to `settings.json` or `settings.local.json` supplies the `autoMode` key in its new text, the shell command, the
     session's id (else the record's path), the folder and whether a stop follows one are taken from the input, and of a message only the call's name and its text's size in bytes, the text counted, never kept or quoted, and an input it cannot read let through; of a call that sets a check-in
     only its id, name, recurrence and moment (minutes, a time or a cron expression), and of the session's record, the
     transcript at the path that input gives, with tool results and so outsiders' text in it, only the first message's
     words, read for the role they give the session and an orchestrator's name alone, and, of the session's own
     entries, each call that subscribes to a pull request's activity or ends that, with its pull request's number,
     the same fields of each check-in with its entry's time, and of an answer its call id, whether it failed
     and, for a check-in, the result entry's time to bound when scheduling took place, a line's
     JSON read no deeper than a message's blocks, a field of them of another type than its own read as nothing, nothing in them run, followed, kept or quoted, and a record it cannot read let
     through; the
     whole of an edit's input, and of any input a safety hook cannot read, kept only hashed, to name a mark, and the
     lines a commit may add (git's diff of what is staged and not staged, and of each commit made that `main` lacks,
     with its message, author and committer), the files git does not track yet, the copies of LICENSE and NOTICE and the
     owner's terms file are read for a secret or a personal term alone, nothing in them run or followed, and so is what a
     step an entry under `permissions.allow` of the project's `.claude/settings.json` matches sends: its fields, its
     input and a file it names in the project, none the project's git ignores, or the temporary folder, and the owner's
     account in the entries of `main`'s copy of that file (#2259); where a command pushes,
     git's configuration (the hooks folder, the settings that run a program at a commit or beside it, and where the
     files it includes lie) and the hooks folder's entries, their modes and where each link on their way leads are read
     to tell what may run, as names and places alone, nothing in them run or opened, and the files a command writes are
     placed against the files it includes; to tell whether the folder a command starts in is git's own program folder,
     the hook runs `git --exec-path` once, in the system's temporary folder with nothing from the command, and reads
     that folder's real path; what a safety
     hook (edit, commit) cannot read it refuses once; where its own work throws, the edit hook refuses once and the
     commit hook every time, save on a command that only reads or prints, refused once; and the stop hook lets the reply
     end; limits: 64 MB of the input
     (`HOOK_BYTES`, written again from the shared reader's `STDIN`) and 200 deep (`DEEPEST`, from `scripts/guards.mjs`),
     a test holding each in step, past either an input it cannot read; 64 KB of a command and 32 commits or folders on
     its way (`LONGEST`, `FOLDERS`), a commit in a longer or wider command refused, and a step such an entry may match in
     a command past 64 KB (`ALLOWED_BYTES`), or past 4 KB where the hook could not read the input (`LONG_CALL`); 1 MB of
     a file such a step sends, past which it is refused; 48 levels of nested substitutions and
     expansions (`SCAN_DEEP`), past which a command that pushes, commits or writes to the host is refused; 64 MB of git's output, past which
     what it gives is unread; 4 MB of a file read beside git, no link, opened without waiting and checked as a regular
     file on the descriptor it is read through, no further than a byte past that (`heldText`), an untracked file past
     it, or one that is no regular file, skipped, which the pull request's checks read, and a copy of LICENSE or NOTICE past it read
     as none; 32 made commits a call (`MADE`), the rest at the next; 1 MB of the terms file, read the same way, a link
     followed, else one it cannot read; 15 s of a safety hook's own work before an edit and 25 s before a command
     (`BUDGET`), counted from the start of the hook's command, the whole seconds the kit's form tells it spent before
     it with one more, each at least 5 s inside every tool's timeout for the hook, a test holding them there, past which,
     its work ended, the edit hook refuses once and the commit hook every time, and both every time where the kit's form
     spent it all before the work started, the form's own git bounded by the same budget and refused past it; and of the quick check, `main`'s command, 240 s and 16 MB of its output
     (`QUICK_TIME`), past which the reply ends unchecked; 8 KB of a message's text (`MESSAGE_BYTES`), past which it is refused every time; of the record the check-in hook
     reads, 64 MB (`RECORD_BYTES`), past which it is not read, 4,194,304 characters of a line (`RECORD_LINE`), past
     which the line is skipped, and 5 s of reading it, asked before each line parsed (`RECORD_TIME`), past which the
     call goes on unread; of its first message's words, as many characters as a line at most, past which they give no
     role, read for the role in time that grows no faster than their length, a word or a gap after "Role:" or "you
     are", a line's lead before "Role:", and another role's word past its stem, each read for 40 characters
     (`ROLE_RUN`), past which it gives none; hostile tests: `tests/tool-hooks-test.mjs`.
   - what Claude Code hands the helper hook before a helper starts (`scripts/helper-call.mjs`; `tools/claude.md`, "Pass
     both model and effort"), run as the hooks above are: only the call's tool name, its type, model, effort and
     prompt and the session's id are taken, as text, the prompt and the id only hashed to name a mark, with the names
     in the project's `.claude/agents`, whose files it never opens; nothing in them is run or followed, and whatever it
     cannot read lets the call go on, the effort max refused before any step that can fail; limits: the input's bytes
     as the core's hooks bound them (`HOOK_BYTES`), past which the call goes on unread; none on its depth, since
     nothing beneath the call's own fields is walked and the parse reads a nested value without recursion; none of its
     own on time, as above; hostile tests: `tests/helper-call-test.mjs`.
   - what Claude Code, Codex or Kiro hands the work-saved hook at a session's start, after it condenses (#2147) and at
     a stop (`scripts/work-saved.sh`; #2107), run from `main`'s copy as the hooks above are: only whether a stop follows one
     is taken, the key `stop_hook_active` set to `true`, at any depth, matched on the text (a field's text that spells
     it holds its quotes escaped, so is not it), and nothing else in it is read, run or followed; an input within the
     bound that lacks the key, none at all among them, is a first stop, refused once where work is not yet on the host;
     limits: 64 MB of the input, counted in bytes, a NUL among them (`bound`, the tool hooks' `HOOK_BYTES` written
     again, a test holding it to the shared reader's `STDIN`), past which it is unread and a stop lets the reply end;
     none on its depth, since it is not parsed; none of its own on time for it, matched once; hostile tests:
     `tests/work-saved-test.mjs`.
   - every file the core's scripts read, beneath each reader above: read through one shared reader alone
     (`scripts/own-read.mjs`, which `scripts/one-reader.mjs` holds every script of `scripts/` to, counted from the
     folder itself; #1579), and only where it lies inside the folder its reader names (the project's, the core's own,
     or the one a file it is given stands in), every link on its way followed, and is a regular file within its bound, read through one descriptor opened without
     waiting; the standard input within its own; a markup or a number out of range is its reader's to refuse, by the
     shape it checks; limits: 1 MB of a file where its reader names no other limit (each above names its own), 64 MB of
     the standard input, past which it is not read; hostile tests: `tests/own-read-test.mjs`, the check's
     `tests/one-reader-test.mjs`.
