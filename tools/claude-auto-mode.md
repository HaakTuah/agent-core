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

**The repository's settings allow the routine host calls** (#2259). By default the classifier judges each step as the
rule before says. The one condition that changes it: where the tool loads them, a call that matches an entry under
`permissions.allow` in the project's `.claude/settings.json`, which the kit writes with the project's *owner's account*,
runs without the classifier; one that matches an entry under `deny` is blocked in every mode, wherever the session runs
(the tool's documentation, "Configure permissions" and "Configure auto mode", read on 8 December 2026). A session whose
log says it dropped the allow entries, its folder not trusted, has none of them. The entries allow five kinds of call,
the host calls in a repository of the owner's account, the commits and pushes in the project's own: turning on
auto-merge; posting a comment, or a review that only comments; committing, and pushing to a branch other than `main`;
editing the text or title of an issue, a pull request or a comment; and deleting a branch, which the push entries let
through as `git push origin --delete`. The `deny` entries keep out a push to `main`, its deletion by a push or a host
call, and any push on `agents-stop` or gh step that names it. Since every entry matches the command's words alone, the hook before a
shell command (`scripts/tool-hooks.mjs`) refuses, in every mode, a push it can read that may write or delete either,
however it is spelled and wherever it stands in a step, a host call whose route, fields or query, their escapes read,
name either, any rulesets or a merge, and either whose target it cannot tell (a word the shell builds where the program
of a push or a host call would stand, or a word or a program's text it cannot read, in a command that names a push, a
commit or a host call, in a repository or not, and a command it cannot read to its end that names git or holds a word
the shell builds; a push that git's settings or an option send on to submodules, the
setting git reads last counting; a remote helper of git's, by its own name or by git's word for it, or a gh alias set,
which run what it never reads; a git given an option before its command word that the hook does not know, as a step's
program or before a push; an arithmetic expression (`((…))`, `$((…))`, `$[…]`, a `let`, a declaration of numbers or
of a name's reference, `[[`'s comparisons of numbers, a subscript, an array's included, a substring or a name read through another, of a word and not of digits alone,
in the command or in any text it gives a program, which may hand it to a shell (an interpreter's or awk's where it names
a shell), or in a shell's here-string or here-document) beside a text the shell keeps as written, a shell, an
interpreter or awk that reads its program from its input, and a text one of them runs (awk's where it may run a command)
that names git, a push, a commit or a host call, its quotes taken out; a gh step that names `agents-stop` or whose
command word the shell may build, and a host call's options before `api`, each `api` past them read as its command
word, and a step that gives `api` more than 8 times, past options or not; a git step that makes, moves or switches to a branch named `agents-stop`, or writes a remote's branch or its
settings (a ref named under refs/remotes, or under remotes as git takes it, in any case; one written or fetched from its input, or written under a name the shell builds; a remote's
branch deleted, moved or copied; a remote removed, renamed or sent elsewhere; a setting of a remote, of a URL's
rewriting or of an included file, or one whose key the shell builds, save that key alone, quoted, which only reads, or git's settings edited; a long option by any beginning git takes as it), and a step, not one that only reads, that names git's
refs, packed refs, settings or a worktree's settings, or git's folder itself, or a redirection to them, in any case, a
short option's value written onto it too, as the command spells their path or as git reads it, a doubled slash, a `.`
or a `..` read; in no
repository, a git step not git's own (an alias, or a program git finds by its name), given a setting, git's variables,
an editor, a pager or the path, set by any step of the command or after a step of git's settings, or that runs a text
or a program (`submodule foreach`, `rebase --exec`, `bisect run`, `difftool --extcmd`, `--upload-pack`, `clone
--config`, `init --template`, `archive --exec`), a push in a text another program runs, and a text a shell or another program runs that
names git, a push, a commit or a host call, or holds a word the shell builds, which may push unread; a
host call that may write and holds a word the shell builds, save a value of `--jq` or `--template`, which only shapes
what it prints, any host call holding one the shell may split or builds where an option may stand, or one that sends a
file to a route of refs, branches or merges, whose route holds a `..`, whose field naming a branch is read from a file,
or whose graphql query is sent from a file or names a mutation of refs, merges, a linked branch, a branch's commits, its
protection or a ruleset); a workflow's start may name `main`, which it does not write. It reads the command's own words,
and a step `find` runs as its own, not a file a step runs, what a program builds or decodes as it runs, arithmetic
in other forms, git's settings set otherwise (git's variables, a file no step names), a path or a branch's name the
shell builds, nor what another program writes in git's folder, and it runs as the repository last fetched it from `main`: the host's own protection guards `main`. And a step an allow entry matches that is not its kind's plain
form: one with words before its program, or in a command that sends output to a file, a host call with a field, an
option or a route its kind does not take, a text it sends (a route among them), a commit's message or a branch's name a push sends that holds a secret
or a personal term, or is sent while their file cannot be read, comes from a file outside the project and the temp
folder, of git's own or named in a command with another step of git's own, one no entry matches or one that may change
the folder or write a file, or comes from an input it cannot read or a here-document the shell expands, a push of a tag
or with a push option, git's settings' among them, or in a command that may change the folder or git's settings, or a
forced push to what is not plainly a branch. A command past 64 KB that holds an entry's first two words is refused,
and a long one the hook could not check, every time. A command an entry matches whole may hold no step that no entry matches
itself. The trigger is a session's call; the actor is the tool, which reads the settings, and no session adds or widens
an entry (floor rule 3). It does not mean that a session reads an entry as leave beyond its kind: an entry matches the
command's words, which can carry more than its kind, so the session writes each call as `tasks/github-calls.md` does,
deletes a branch only once its pull request has merged, edits a text without deleting it, and turns on auto-merge only
for a pull request of its own, since the entry tells none from an outsider's (floor rule 4); nor that anything else
that deletes on the host is allowed; nor that what guards a merge changes: the host's protection of `main` still guards
every merge; nor that a session makes a folder trusted to load them, which is the owner's choice. Reason: on the night
of 7 December 2026 auto mode held three routine steps for the owner, and each line stood still until the owner came
back, while a cloud session reads no user settings, where the owner's own `autoMode` entries stand. Held by
`tests/init-test.mjs`, which reads that every allow entry is a commit, a push or a call to the owner's account's
repositories that neither merges nor deletes on the host, and that the deny entries stand, and by
`tests/tool-hooks-test.mjs`, which reads that the hook refuses such a push or host call in each spelling and lets one to
another branch through, and that it lets each allowed kind through in its plain form and refuses it in any other.

**The owner may allow the checkers' run once** (#1086). By default the classifier judges the run of a program the core
fetched. The one condition that changes it: the owner adds, once, the entry below to `autoMode.allow` in the owner's
own user settings (`~/.claude/settings.json`, inside its top-level object, merged with any `autoMode` there),
`"$defaults"` first so that the built-in exceptions stay, and `<account>` written as the *owner's account*; the
classifier reads it as prose and still judges each run against it (its documentation, "Configure auto mode", read on
22 November 2026). It reaches only the sessions of the computer whose user settings hold it: a cloud session reads no
user settings ("Settings in cloud sessions", read the same day). The trigger is the owner's choice to add it, and the
actor is the owner alone, by hand: no session writes it or asks for it to be added.

```json
"autoMode": { "allow": [
  "$defaults",
  "In a repository under github.com/<account>, running the program at the path that the core's lychee.sh or workflow-tools.sh (scripts/ in the core's repository, core/scripts/ in a project) just printed as LYCHEE=, ACTIONLINT= or ZIZMOR=, by that variable set from what the script printed in a command the classifier can read, is allowed; never a program at any other path, nor one in another account's repository."
] }
```

It is safe: the script, a protected file of the owner's own repository (floor rule 3), prints the path only after the
program, or for zizmor its wheel, matched the SHA-256 the core names for its version (floor rule 7), a check the
classifier cannot see and the script makes.

Left out: an entry under `permissions.allow` for that run, which a pattern of the command's words cannot keep to the
program the script checked, since any program can stand at the path it prints; an entry under `autoMode.environment`
that trusts the whole account, which would let through far more than these steps; and `node.sh`, which installs Node in
place and sets no path. It does not mean that an entry reaches beyond the owner's own repositories, that a session reads
one as a mandate beyond what it says, or that a refusal of any other step is allowed. Reason: on 20 and 21 November
2026 auto mode refused the run of a pinned tool, among other steps, each then waiting on the owner. Held by nothing a
check reads, since the entry stands in the owner's settings, outside every repository.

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
