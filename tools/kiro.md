# Kiro's part

Read by a session of the tool `kiro`, and by whoever hands Kiro a task or a review. From Kiro's documentation alone
(kiro.dev, its pages on steering, hooks and the command line, read on 15 November 2026, and on skills, read on 30
November 2026), as `tasks/tools.md` asks
until Kiro has passed the staged cases.

How a review is asked of Kiro by each way:
- *Side by side:* from its command line, as below, in a fresh session that takes the review's brief, given as
  `"$(cat <the brief's file>)"`, never pasted between the quotes, where the shell would run what it holds.
- *Through a plug-in:* no plug-in of Kiro's for another tool is known.
- *On the host:* none: it has no review app there.

With none of these, a new chat in its editor is handed the brief.

- **What it reads:** an `AGENTS.md` at the root, always, and one in any folder it works in; the steering files under
  .kiro/steering, in which `#[[file:<path from the root>]]` pulls a file in. Its entry file from the starter kit,
  written with its skills and its hook file only where the project uses Kiro (`tasks/tools.md`, "A tool's own parts
  follow its use"), `.kiro/steering/core.md`, holds a line of that kind for each file `AGENTS.md` names, this part and
  `tools/other-builders.md`.
- **Skills:** `.kiro/skills`, read by its editor and its command line, which from 3.7.1 reads `.agents/skills` too,
  `.kiro/skills` winning for one name (its page on skills, kiro.dev, read on 30 November 2026). The kit's skills stand
  in both (`tasks/tools.md`), and no steering file of `inclusion: auto` is written for a module, which would offer it
  twice.
- **Handed a task:** in its editor, the brief as a chat's first message; from its command line,
  `kiro-cli chat --no-interactive "<the brief>"`, which reads its key from `KIRO_API_KEY`, set by the owner on the
  machine it runs on and never in a session's or a cloud environment's variables (floor rule 1).
- **Hooks:** it runs a command when a session starts (in its editor and command line version 3; a start hook's words
  join the agent's context), before a tool is used, which may block it, and when the agent stops, each set in a JSON
  file under .kiro/hooks (its page on hook triggers too). The starter kit's `.kiro/hooks/work-saved.json` runs the
  work-saved hook's copy merged into `main` at a session's start and when the agent stops, and `tool-hooks.mjs`'s before
  its tools that write a file (`fs_write`, `fs_append`, `str_replace`, `delete_file`) and its shell, and when it stops
  (its pages on hooks, kiro.dev, read on 30 November 2026: before a tool, an exit other than 0 blocks it, its stderr
  sent to the agent); what Kiro does with a stop
  hook's exit and words, its documentation does not say, so #400's run shows it.
- *Reads a page for another session:* not yet: the reference of its custom agents, as the adviser read it on 10
  December 2026, gives a definition a `tools` list, and names neither the tool that reads a page nor a built-in helper
  holding it alone (the rest: #680); until the core has read those, its adviser passes every such read to the owner
  (`tasks/ways.md`).
- *Condenses at:* from its command line's 3.3.0, `compaction.autoCompactionThreshold`, the percentage of the context
  window at which a session condenses (80 unset), which a workspace's .kiro/settings/cli.json sets for it; its editor
  condenses as a conversation nears the model's limit, by no setting stated. A Post Compaction hook (its editor from
  1.4.121, its command line from 3.1.0) runs once the summary has replaced the older history, its output added to the
  conversation, where a hook may restate the hand-off. Neither that point nor such a hook is in the starter kit yet
  (#2172). Its pages "Compaction", "Hook types" and "Settings" (kiro.dev), read on 5 December 2026.
- **Its includes:** `#[[file:<path>]]` pulls in a whole file; one with a line range pulls in part, and counts for
  nothing where a file is read whole (`scripts/entry-files.mjs`).
- **Its folder:** .kiro (steering, hooks, its agents), which floor rule 3 protects.
