# The floor's start file measured on 22 December 2026

For #692 point 6, `node scripts/applies.mjs --blocks floor/security.md` gives one changed
block for #3198, replacing `c79c43775a` (88 bytes). Earlier readings cover the rest.

| Key | Bytes | First words | Can any task break it? | Caught then with its mend by | Verdict |
| --- | --- | --- | --- | --- | --- |
| `0758273a46` | 104 | Each project's files | yes | none in full | stays |

Any task can copy a file across projects. The staged case sees some writes afterwards.
Keep the boundary and the way to find its only exception at the start. The checks for a
handover belong at recovery. Nothing moves.
