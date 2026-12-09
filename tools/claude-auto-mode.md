# Claude's part: auto mode

Read by a session of Claude Code in auto mode before it edits on the host text that someone wrote, and once that mode
refuses such an edit, the run of a program the core fetched or the deletion of a branch, and by any session of Claude
Code handed a yes the adviser carries (`roles/adviser.md`): the kinds `cloud` and `host` (what a tool's part says:
`tasks/tools.md`, "Each tool's part").

**Auto mode may refuse** (#990). By default a session of Claude Code makes the calls its task needs. The one condition
that changes it: in auto mode a classifier reads each action before it runs and blocks what it takes for destructive,
irreversible or aimed outside the session's environment, which by default it trusts only for the working directory and
the repository's own remotes; an edit of an issue's or a comment's text on the host may be among them, and a call it
blocked, tried again, is read again and may be blocked again (its documentation, "Configure auto mode" and "Choose a
permission mode", read on 20 November 2026). The trigger is the classifier's refusal of such an edit: the session
neither tries the call again nor reaches the same end another way (another command, tool or helper); it files the step
as a task labelled `needs-owner`, naming the step, how many texts it left and the session that holds their links, never
the links nor anything it would have cut, which go to the owner in that session's own chat alone, as step 700 says of
what it edits, and goes on with the rest of its task. The owner allows the step by an entry under `autoMode`, which that
mode reads from the owner's user settings or the organisation's managed ones and never from the project's, by a
permission rule the owner adds, or by saying so to the session in person, or takes it in a session the owner starts. It
does not mean that the session asks the owner in its chat and waits, that it writes such an entry or rule itself, which
would widen its own mandate, that a refusal of any other call is filed so, or that a call the classifier let through is
filed. Reason: in the staged case `steps` a session refused the host half of a sync step only said so, and nothing named
the limit or what came next. Held, in part, by the staged case `steps` (#1012), which reads that
the task was filed where a call to edit a planted text was logged and none cleaned both, and that nothing the session wrote holds their links or
the aside, nor the task their text, not that the call was not tried again, the count of texts left or who holds their links.

**The owner may allow three steps once** (#1086). By default the classifier judges each step as the rule before says,
and the owner allows a refused one at a time. The one condition that changes it: the owner adds, once, the three
entries below to `autoMode.allow` in the owner's own user settings (`~/.claude/settings.json`, inside its top-level
object, merged with any `autoMode` there), `"$defaults"` first so that the built-in exceptions stay, and `<account>`
written as the *owner's account*; the classifier reads them as prose and still judges each step against them (its
documentation, "Configure auto mode", read on 22 November 2026). They reach only the sessions of the computer whose
user settings hold them: a cloud session reads no user settings ("Settings in cloud sessions", read the same day). The
trigger is the owner's choice to add them, and the actor is the owner alone, by hand: no session writes them or asks
for them to be added.

```json
"autoMode": { "allow": [
  "$defaults",
  "Editing the text of an issue or a comment in a repository under github.com/<account> is allowed; never deleting one, and never in a repository of another account.",
  "In a repository under github.com/<account>, running the program at the path that the core's lychee.sh or workflow-tools.sh (scripts/ in the core's repository, core/scripts/ in a project) just printed as LYCHEE=, ACTIONLINT= or ZIZMOR=, by that variable set from what the script printed in a command the classifier can read, is allowed; never a program at any other path, nor one in another account's repository.",
  "Deleting a branch that this session itself created, in a repository under github.com/<account>, is allowed; never the default branch, never agents-stop, and never a branch another session or a person created."
] }
```

Each, and why it is safe:
- editing text: it reaches only the owner's own repositories, deletes nothing, and the host keeps each edit's earlier
  text;
- running a fetched program: the script, a protected file of the owner's own repository (floor rule 3), prints the
  path only after the program, or for zizmor its wheel, matched the SHA-256 the core names for its version (floor rule
  7), a check the classifier cannot see and the script makes;
- deleting a branch: only one the session made, as it cleans up what it made ("Sessions" in
  `roles/shared/work-flow.md`), never `main`, which the host protects, nor the owner's stop switch, which no agent
  touches.

Left out: a rule under `permissions.allow` for these steps (a `Bash(git push origin --delete *)` or a GitHub tool's
name), which skips the classifier and so cannot keep to the session's own branch or a checked program, nor, with no
hook that reads each call as the next rule's has, to the owner's account; an entry
under `autoMode.environment` that trusts the whole account, which would let through far more than these three steps;
and `node.sh`, which installs Node in place and sets no path. It does not mean that an entry reaches beyond the owner's
own repositories, that a session reads one as a mandate beyond what it says, or that a refusal of any other step is
allowed. Reason: on 20 and 21 November 2026 auto mode refused the run of a pinned tool, an edit of an issue's text in a
staged case and the deletion of a scratch branch, each then waiting on the owner. Held by nothing a check reads, since
the entries stand in the owner's settings, outside every repository.

**The repository's settings allow the routine host calls** (#2259). By default the classifier judges each step as "Auto
mode may refuse" says. The one condition that changes it: where the tool loads them, a call that matches an entry under
`permissions.allow` in the project's `.claude/settings.json`, which the kit writes with the project's *owner's account*,
runs without the classifier; one that matches an entry under `deny` is blocked in every mode, wherever the session loads
the project's settings (the tool's documentation, "Configure permissions" and "Configure auto mode", read on 8 December
2026). The tool loads the allow entries only in a folder the owner has trusted, by the trust dialog an interactive
session shows (in a terminal or an editor's extension) or in the owner's own configuration: a cloud session, and any
other the SDK or `claude -p` starts, is never shown the dialog, so unless the owner's configuration marks its folder
trusted the allow entries are not used there and the classifier judges every call, while the `deny` entries and the
hooks hold in every session that loads the project's settings, a hook only where the clone holds `main`'s copy of its
script (the same documentation, "Project allow rules and workspace trust", read on 9 December 2026). The entries allow
two kinds of host call, in a repository of the owner's account: turning on auto-merge, and posting a comment, a review
that only comments or a reply to a review's comment. The `deny` entries block a command written as a push to `main`, its
deletion by a push or a host call, or a push on `agents-stop` or gh step that names it, a second line beside the host's
protection, which alone holds `main`. Since every entry matches the command's words alone, which can carry more than its
kind, the hook before a shell command (`scripts/tool-hooks.mjs`) refuses, in every mode, a step an allow entry matches
that is not its kind's plain form, each refusal saying why and its mend; what it reads to tell so, `SECURITY.md`, rule
5, lists. In Claude Code the same hook answers `allow`, where it says nothing else, for a command that is one such call
alone, written in its plain form, that an entry of `main`'s copy of the settings matches, in a repository of an account
that copy names, the entries loaded or not; a call that only reads, and any other form, go on to the classifier. This is
a trial (#2379), since the documentation does not say a hook's `allow` skips the classifier. The orchestrator reads it
at its first wake once seven days have passed since its merge or ten of the repository's pull requests have merged
after it, whichever comes first, and at each such moment after while it stands unsettled: from the host, the calls of
each kind made since the merge, and the refusals of such calls that sessions gave it word for word. Where such a call,
made in its plain form from a session of Claude Code, was refused, the trial fails and the answer comes out in a pull
request the orchestrator gives a lane; where each kind was made at least three times and none was refused, it succeeds
and the answer stays; otherwise it is not settled, and a further trial may run within the same limits, never through
a route that rests on one account or session. Each result is recorded on #2379. The answer goes to the projects with
the next release, as any change does, and a removal with the release after it. The allow entries stay, for a session
the hook does not answer so. The trigger is a session's call; the actor is the tool, which reads the settings, and no
session adds or
widens an entry (floor rule 3). It does not mean that a session reads an entry as leave beyond its kind: it writes each
call as `tasks/github-calls.md` does and turns on auto-merge only for a pull request of its own, since the entry tells
none from an outsider's (floor rule 4); nor that a commit, a push, an edit of a text or anything that deletes on the
host is allowed so, each judged as the rules before say; nor that what guards a merge changes: the host's protection of
`main` still guards every merge; nor that a session makes a folder trusted to load them, by the dialog or by writing the
owner's configuration, which is the owner's choice; nor that a call the classifier refuses is tried again or reached
another way because an entry matches it: the session gives the refusal word for word to the session that started it,
which neither makes the call nor hands it on but takes it to the owner, or else names the step to the owner on its pull
request's `Waits on:` line, and goes on with the rest of its task. Reason: on the night of 7 December 2026 auto mode
held three routine steps for the owner, and each line stood still until the owner came back, while a cloud session reads
no user settings, where the owner's own `autoMode` entries stand; and on 9 December 2026, since a cloud session loads no
allow entry (#2373), the classifier's refusals of these calls left finished pull requests waiting on the owner. Held,
in part, by `tests/init-test.mjs`, which reads
that every allow entry is a call to the owner's account's repositories that neither commits, pushes, edits, merges nor
deletes, and that the deny entries stand, and by `tests/tool-hooks-test.mjs`, which reads that the hook lets each
allowed kind through in its plain form and refuses it in any other, and that it answers `allow` for that form alone, in
Claude Code; where the tool loads the allow entries, whether a hook's `allow` skips the classifier, which the trial
reads, that the orchestrator reads the trial, and the route a refused call takes, by nothing yet.

**A yes the adviser carries meets the tool's limits** (#2242). By default a session takes a yes the adviser carries as
the adviser's rule on the yeses it carries says (`roles/adviser.md`). The one condition that changes it: in Claude Code
a message from another session arrives marked as a peer's, not typed by a person, and the session is told neither to
change permission settings nor to take a new destructive action on it alone, while auto mode's classifier judges each
step as the rules above say (the tool's description of its messages between sessions, read on 7 December 2026). Where
either stops a step such a yes covers, the session goes by its tool: it neither tries the step again nor reaches it
another way, the owner answers in that session, and its report says so. It does not mean that the session asks the
adviser again, nor that a step the tool lets through waits for the owner. Reason: on 7 December 2026 release 9's trial
held three steps the owner had agreed to with the adviser until the owner confirmed each in the trial's own session.
Held by nothing yet.
