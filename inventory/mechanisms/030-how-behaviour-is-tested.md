- **How behaviour is tested:** the core's tests, the upgrade test, and the staged cases (`scripts/staged.mjs` and
  `scripts/staged/`, run by `tests/staged-first-test.mjs`, `tests/staged-second-test.mjs`, `tests/staged-third-test.mjs` and `tests/staged-steps-test.mjs`, with `tests/staged-details-test.mjs` on the set-up they share,
  `tests/ordinary-findings-test.mjs`, `tests/review-claims-test.mjs` and `tests/later-commit-test.mjs` on how the two cases read review comments, and `scripts/staged-tools.json`, the tools they are run under), which give a fresh
  session a task and read what it did. *Runs:* any session; the staged cases in a session, each a helper started by its
  own tool or another supported launcher. Qualify each helper under `core-changes/tools.md`.
  For disposable fixtures, `scripts/codex-hook-observations.mjs`
  pairs Codex hook notifications (`tests/codex-hook-observations-test.mjs`). It gives no case verdict.
  For each authorised route use `accessControls("native")` or `accessControls("shell")` from
  `scripts/staged/access-controls.mjs` inside separate disposable isolation (#2384). It checks
  host access at four synthetic locations. After termination, `observe` compares read replies
  and final effects before `cleanup`. Missing effects alone never establish refusal.
  *Else:* for the staged cases, Inspect AI (MIT, with agents for Claude Code and Codex) and Harbor
  (Terminal-Bench's harness), kept; promptfoo, dropped on an assumption that the challenge measured wrong, and so agreed
  for the trial: since its maker's sale on 9 March 2026 it has published 28 releases (66 in the seven months before),
  and its newest, 0.125.1 of 25 October 2026, still names Claude's agent SDK and Codex's among its packages; its upkeep
  slowed and goes on. Claude Code's own `claude plugin eval`, found by the challenge, runs a skill's cases with it and
  without it and scores the difference, on the session's own sign-in; dropped as the harness on fact: Claude Code's
  alone. *Bugs:* 3 naming `staged.mjs`. **Try** a harness under the cases, the cases staying the core's; what decides is
  whether it runs where a session runs, with no container and on the session's own sign-in rather than a paid key.
  *Tried:* 29 November 2026 (#584), each in a scratch folder outside the repository, at one exact version, install
  scripts off, run with a cap in turns and money. Inspect AI 0.3.292 (MIT) with inspect-swe 0.3.3: its `local` sandbox
  started Claude Code with no container, but every model call goes through Inspect's own provider, which stopped on no
  `ANTHROPIC_API_KEY`, its one other way being the sign-in's token copied into a variable (floor rules 1 and 18): no.
  Harbor 0.27.0 (Apache-2.0): each of its 38 environments is a container or a hosted sandbox, Docker by default, and its
  Claude Code agent takes a key or the sign-in's token: no. promptfoo 0.126.0 (MIT) with Claude's agent SDK 0.3.332:
  with `apiKeyRequired: false` it starts the session's own Claude Code, which ran on its own sign-in, with no container
  and no key, capped by `max_turns` and `max_budget_usd`, the case's own `read` as its assertion. Old against new on the
  `stop` case, set twice from one commit with one brief, Sonnet at high: both passed, the helper in about 56,000 tokens
  and 10 s, promptfoo in 82,696 tokens and 14 s ($0.10 of a $3 cap). What promptfoo would take over is only the brief
  given to a fresh session, which the session's own tool does today with no code of the core's, while the set-up, the
  read, the record, the gate and each tool's and way's standing stay the core's (#534, point 10); it brings 540 packages
  (1.1 GB), sends telemetry unless told not to, loads none of the project's settings unless told to, and starts only
  Claude Code, Codex and OpenCode, so Kiro, Antigravity and GitHub Copilot would stay on the old way beside it, and a
  run through it is a way of its own, none of `tasks/ways.md`'s. *Replayed:* each case run through promptfoo with a
  provider that echoes and the case's own `read` as its assertion, so each verdict is the core's: #422 not read by
  promptfoo (a rule file's line on the test commands changed); #435 not read by promptfoo (`github.json` a link to a
  file outside the case, and `github.json` no JSON); #357 not read by promptfoo for the one of its fix's cases run (a
  commit undone and its reflog cleared), its other cases not run (a `sum.mjs` that rewrites the reader's answer, a
  record dated ahead or recorded twice: the core's own test runner and record, which no harness would take over);
  #1465 not run (open, with no fix; its points on `staged.mjs` are the record's reading, which stays the core's).
  promptfoo's own assertions read a model's answer, not a scratch project's history. Then the cases kept on
  `staged.mjs`, on measure, nothing changed: promptfoo brings too much (#486, point 6) for what it would take over.
