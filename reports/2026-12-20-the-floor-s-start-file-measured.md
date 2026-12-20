# The floor's start file measured on 20 December 2026

For #692 point 6, #2597 changes only the topic index in `floor/security.md`.
Any task can reach a check, hook or settings entry without an issue tag.
No check ensures the writer opens the right topic before editing. Keep the
pointer at the start and the rule in the workflows topic. Nothing moves.

`node scripts/applies.mjs --blocks floor/security.md` gives this replacement
for `10685c75e0` (554 bytes). Earlier records cover every other block.

| Key | Bytes | First words | Can any task break it? | Caught then with its mend by | Verdict |
| --- | --- | --- | --- | --- | --- |
| `29e38ceea8` | 553 | What protects the owner's accounts | yes | none | stays |
