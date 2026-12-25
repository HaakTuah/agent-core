# Claude's part: auto mode

Read by a Claude Code session in auto mode before it edits on the host text someone wrote, and once that mode
refuses such an edit, the run of a program the core fetched or the deletion of a branch, and by any Claude Code
session handed a yes the adviser carries (`roles/adviser.md`): the kinds `cloud` and `host` (for `claude` sessions)
(what a tool's part says: `tasks/tools.md`, "Each tool's part").

Cited issues are in agent-core.

In this guide, “the classifier judges each step” means each call Claude Code sends to the classifier.

**Auto mode may refuse** (#990). By default a session of Claude Code makes the calls its task needs. The one condition
that changes it: in auto mode a classifier reviews actions sent to it and blocks what it takes for destructive,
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

**The owner may allow three steps once** (#1086). By default the classifier judges calls it receives,
and the owner allows a refused one at a time. The one condition that changes it: the owner adds, once, the three
entries below to `autoMode.allow` in the owner's own user settings (`~/.claude/settings.json`, inside its top-level
object, merged with any `autoMode` there), `"$defaults"` first so that the built-in exceptions stay, and `<account>`
written as the *owner's account*; the classifier reads them as prose when judging a call (its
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
name), which can skip the classifier and so cannot keep to the session's own branch or a checked program, nor, with no
hook that reads each call as the next rule's has, to the owner's account; an entry
under `autoMode.environment` that trusts the whole account, which would let through far more than these three steps;
and `node.sh`, which installs Node in place and sets no path. It does not mean that an entry reaches beyond the owner's
own repositories, that a session reads one as a mandate beyond what it says, or that a refusal of any other step is
allowed. Reason: on 20 and 21 November 2026 auto mode refused the run of a pinned tool, an edit of an issue's text in a
staged case and the deletion of a scratch branch, each then waiting on the owner. Held in part by Claude Code's edit
hook (`scripts/tool-hooks.mjs`). When invoked it refuses an Edit or Write that supplies the `autoMode` key in
"settings.json" or "settings.local.json" in any folder. Shell writes and whether a session asked for an entry stay with review.

**The repository's settings allow the routine host calls**. By default a routine call can reach the classifier.
The one condition that changes it here is a matching permission rule that Claude Code applies. A narrow
shell allow rule can let a call skip the classifier. Auto mode removes broad shell allow rules and can
suspend narrow ones too.

The kit writes `permissions.allow` entries in the project's `.claude/settings.json` for repositories under
the *owner's account*. They cover turning on auto-merge and posting a comment, a review that only comments
or a reply to a review's comment. When applied, the `deny` entries block matching commands in every mode,
including pushes to or deletion of `main` and pushes or gh calls naming `agents-stop`. The host still
protects `main` independently.

- In a cloud project thread, no repository permissions, hooks or environment settings apply, even with one
  repository. Outside project threads a cloud session reads shared settings if it opened with one repository
  and none has been added since. Anthropic-hosted sessions with multiple repositories read only `enabledPlugins`
  and `extraKnownMarketplaces` from each.
- Enabling `allowManagedPermissionRulesOnly` excludes project permission rules. Managed policy can
  separately restrict project hooks.
- Project allow entries require the owner's trust in the project folder itself. Trust in a parent is insufficient.
  The owner can grant trust in the interactive dialog or in configuration. Cloud sessions, the SDK and
  `claude -p` show no dialog. This condition does not determine whether `ask`, `deny` or hooks apply.

See Claude Code's "Settings in cloud sessions", "Project allow rules and workspace trust", "Settings reference",
"Hooks" and "Configure auto mode" (read on 25 December 2026).

When invoked, the kit's shell hook runs `scripts/tool-hooks.mjs` from `main` or refuses the step if git cannot
supply that copy. Since a pattern can match more than the plain form, the hook checks allow entries from both
the working tree and `main` in every mode. It refuses a matching step outside its kind's plain form, saying why
and how to mend it. See the core's `SECURITY.inputs.md` for its inputs.

The hook can refuse a call on a local match, a possible match or unreadable settings. Its refusal cannot
show which rules Claude Code applied or whether the call would skip the classifier. Passing the check
leaves the decision to Claude Code. No session adds or widens an entry (floor rule 3).
It does not mean that a session reads an entry as leave beyond its kind: it writes each
call as `tasks/github-calls.md` does and turns on auto-merge only for a pull request of its own, since the entry tells
none from an outsider's (floor rule 4); nor that a commit, a push, an edit of a text or anything that deletes on the
host is allowed so, each judged as the rules before say; nor that what guards a merge changes: the host's protection of
`main` still guards every merge; nor that a session makes a folder trusted to load them, by the dialog or by writing the
owner's configuration, which is the owner's choice; nor that a call the classifier refuses is tried again or reached
another way because an entry matches it: the session gives the refusal word for word to the session that started it,
which neither makes the call nor hands it on but takes it to the owner, or else names the step to the owner on its pull
request's `Waits on:` line, and goes on with the rest of its task. Reason: auto mode can leave finished pull requests
waiting on the owner over routine steps, and a cloud session lacks the owner's user settings
and may lack the project's allow entries. Held, in the core, in part by `tests/init-test.mjs`, which reads
that every allow entry is a call to the owner's account's repositories that neither commits, pushes, edits, merges nor
deletes, and that the deny entries stand, and by `tests/tool-hooks-test.mjs`, which reads that the hook leaves
each plain call to the tool without a permission decision and refuses other forms that match an entry. No check
yet reads where the tool loads the allow entries or the route a refused call takes.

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
