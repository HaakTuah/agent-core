# The floor's start file measured on 27 December 2026

For #692 point 6, `node scripts/applies.mjs --blocks floor/security.md` gives two changed
blocks for #3361, replacing `29e38ceea8` (553 bytes) and `0758273a46` (104 bytes).
Earlier readings cover the rest.

| Key | Bytes | First words | Can any task break it? | Caught then with its mend by | Verdict |
| --- | --- | --- | --- | --- | --- |
| `ce0356c7a4` | 529 | What protects the owner's accounts | yes | none | stays |
| `aeb77509dc` | 251 | Each project's files | yes | none in full | stays |

The shorter index still directs every task to the topics before acting and keeps the project
numbering and threat model pointers. Any role can produce useful work with no code change
and lose its workspace before handover.
No check sees every delivery or can judge which evidence a successor needs. Keep project
separation and the trigger together. The detailed procedure stays in `tasks/hosts.md`.
