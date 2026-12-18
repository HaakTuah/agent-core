# Setting up the machine where agents run side by side

Read only by whoever sets up the owner's machine for floor rule 18 (the owner, or a session the owner starts for it),
once.

## The owner's checklist

1. **A Linux server of the owner's own,** holding only the projects and what their agents need.
2. **Login by the owner's SSH key only:** password and root login off, no other port open; the system's automatic
   security updates on.
3. **An account for the agents** (such as `agents`) for the launcher and at most one tool.
   Keep every agent account out of the `sudo` group. Its only `sudo` rule runs the test box
   (point 7). Never use the owner's account.
4. **Its tools,** each installed as a program of its own, outside npm. Install Git, the chosen
   providers' clients and the tool that runs them side by side (`tasks/ways.md`). Before choosing
   a launcher, verify terms, plan eligibility, sign-in and automation permissions for that use,
   isolation, recovery and overhead. Never infer permission for hosted agents or third-party tools
   such as Herdr from a subscription alone.
   Install Node separately, without npm, only behind the wrappers of point 7.
5. **Its sign-ins, each with a spending limit.** Use each provider's own client and sign-in.
   Keep a fine-grained GitHub token for the project repositories only, with Contents, Pull requests
   and Issues set to read and write and nothing else, in Git's credential store or `gh`'s login.
6. **Each additional tool, and always Codex if used,** gets its own system account.
   Keep each tool's sign-in in its account alone. Give each the same instructions,
   `node`, `npm` and `npx` wrappers and box rule as the agents' account. After testing Codex,
   document its command line or plug-in, authorised sign-in method and effort here (core archive 122).
7. **The projects cloned** under the account using them, one folder each, and **the test box,** where every command that runs a
   project's code or packages runs (the agents' instructions below list them, where the agents read them); only Git,
   `gh` and the core's sync script, which uses Node's own modules and Git alone, run outside it (floor rule 18).
   It is rootless Podman (or Docker) under a user of its own (such as `box`), which holds no sign-in
   and cannot read any agent's account, so even a way out of the container finds none. Each agent
   account hands it a copy of the clone without `.git`, through one `sudo` rule that runs the box's wrapper as that user
   and nothing else; the wrapper runs the command in a fresh container, with network only for installing packages,
   returns its output and removes the container. Nothing else comes back from the box, except, for a command that adds
   or updates a package, the project's package list and lock file, which the agent checks before committing; so no file
   the box wrote can run on the host. Packages live only in the box, and the clone on the host holds none. On each
   agent account, `node`, `npm` and `npx` are wrappers that run them in the box, save the one command `node
   core/scripts/sync.mjs` (with a full SHA at most, and `NODE_OPTIONS` cleared), so no project script or package runs on
   the host by mistake and the instructions are not the only guard. Written and tested when the machine is set up.
8. **The agents' instructions** (below) copied to where each tool reads its own at the start of every session there:
   `~/.claude/CLAUDE.md` for Claude Code, and Codex's (such as `~/.codex/AGENTS.md`) once its part is written.
9. **Each project's orchestrator** started by the owner from that project's folder.
   Choose an eligible tool at the strongest tier and its effort (`tasks/roles.md`).

## The agents' instructions

Everything else the agents need is in the rules they already read; this holds only what this machine adds:

```markdown
# Where you run

You run on the machine floor rule 18 describes: your sign-ins are on it.

- Use the chosen launcher's command line. Give each session its own pane and clone.
- Starting Claude Code, pass its model (`--model`), and its effort where its command line takes one.
- Run every command that runs a project's code or packages (its install, build and tests, script games and
  simulations, the smoke test, a dev server, `npx`) through the test box's wrapper, never directly, with plain `node`
  or with npm by its full path. Only Git, `gh` and the core's sync script run outside it; no package is ever installed
  on the host.
- GitHub works normally here (`git push`, `gh`); `tasks/github-calls.md` is for cloud sessions only.
```
