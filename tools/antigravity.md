# Antigravity's part

Read by a session of the tool `antigravity`, and by whoever hands it a task or a review. Taken from its
documentation's pages on rules (antigravity.google, read on 15 November 2026), skills (read on 30 November 2026), and
hooks and condensing (read on 5 December 2026), and nothing else (`tasks/tools.md`, "Each tool's part").

Its reviews by each way:
- *Side by side:* none, with no command line of its known.
- *Through a plug-in:* nothing of the kind is documented.
- *On the host:* none.

With none of these, a project asks in its editor, a new conversation given the review's brief, as `tasks/tools.md`,
"Each tool's part", says of a tool with no review app.

- **What it reads:** `AGENTS.md`, GEMINI.md and the rules under .agents/rules (or the older .agent/rules), in the
  folder it works in and each folder above it up to the repository's root, never one below. In a rule,
  `@[<name>](<path from the rule's folder>)` pulls a file in, and `trigger: always_on` loads the rule on every turn.
  Where the project uses it (`tasks/tools.md`, "A tool's own parts follow its use"), the starter kit
  writes `.agents/rules/core.md` for it, one such line for each file named on an `@` line of
  `AGENTS.md`, with this part and the part for a session of another tool.
- **Skills:** `.agents/skills` where it works and in every folder above that, the root the last, and its older .agent/skills
  (its page on skills, antigravity.google, read on 30 November 2026 and 1 December 2026), the shared folder of
  the kit's skills (`tasks/tools.md`); a rule of `trigger: model_decision` for a module would put its path and
  description in the prompt a second time, so none is written.
- **Handed a task:** in its editor, the brief as a new conversation's first message; the core knows no command line of
  its.
- **Hooks:** in .agents/hooks.json, at a conversation's start, before and after a tool and a model call, and at a
  stop (its page "Hooks", read on 5 December 2026); the starter kit writes none yet (core #681).
- *Starts a session:* not yet documented here (core #907).
- *Reads a page for another session:* not yet, its documentation on helpers unread: a read its adviser is asked for
  goes to the owner, as `tasks/ways.md` says where a part names no helper.
- *Condenses at:* not stated: it condenses older turns into a checkpoint as a conversation nears the model's context
  limit, and its pages name no setting for that point. No hook is told of a condense: its start hook runs once, before
  a conversation's first model call, and the input of the one before each model call names none, so none gives the
  hand-off again. Its pages "Compact command (/compact)", "Context command (/context)" and "Hooks"
  (antigravity.google), read on 5 December 2026.
- **Its folders:** .agents and .agent, with GEMINI.md, which floor rule 3 protects.
