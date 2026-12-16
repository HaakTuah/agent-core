# What the reading splits leave (#692, points 3 to 5)

Measured on `main` at `c06ca9bf4e0444bd046135cf6a01cf4f67317897`, after #2636, #2637 and #2644.
No new module or rendering work follows from the two projects' shared profile. Ten files still mix
rules for different readers.

At 11:43 UTC on 12 December 2026, both projects' manifests selected every module. The ten most recently
updated merged pull requests in each project all carried Claude Code attributions (20 of 20). That
sample supports using Claude as the builder for the replay. It cannot identify the tool used in every
session. The other profile facts come from
`reports/2026-11-28-what-a-session-reads-that-is-not-its-repository.md`. The measure counts only the
core's text.

- **Point 3.** None of the 11 facts or kinds without a file of their own reaches 4,096 bytes. The largest,
  `fact:private`, has 1,477 bytes in two files. `kind:sold` has 254 bytes in one.
- **Point 4.** A Claude builder on that profile reads 31,197 bytes in six files at the start. Of those, 5,649 bytes
  name a placeholder and 395 do not apply. Together they account for 6,044 bytes (19.4%), below the 20%
  mark for rendering. The measure counts a whole block even where only one word names the slot.
- **Point 5.** Ten files still have blocks for two places. The table gives only the bytes specific to one
  place. All 86 blocks in the 12 files of `core-changes/` are for the core alone.

| File | Place | Bytes | Disposition |
| --- | --- | ---: | --- |
| `tasks/code-shape.md` | Project | 604 | No material saving under #1778 |
| `tasks/planning.md` | Project | 1,176 | No material saving under #1778 |
| `tasks/roles.md` | Project | 379 | No material saving under #1778 |
| `tasks/updates.md` | Core | 489 | No material saving under #1778. Weigh both blocks under #2599. |
| `roles/orchestrator.md` | Project | 213 | #1778 start file, release 11 under #2474 |
| `roles/shared/how-to-work.md` | Project | 266 | #1778 start file, release 11 under #2474 |
| `roles/shared/inbox.md` | Project | 213 | #1778 start file, release 11 under #2474 |
| `roles/shared/work-flow.md` | Project | 536 | #1778 start file, release 11 under #2474 |
| `floor/topics/reviews.md` | Project | 274 | A split needs the owner's agreement under floor rule 3. |
| `roles/shared/review-guidelines.md` | Core | 252 | A split needs the owner's agreement under floor rule 3. |

## What changes in the copy

#2644 excluded `core-changes/` from new project copies through `.gitattributes` and
`scripts/copy-tree.mjs`. Project builders already omitted these files from their reading, so this
change left the starting measure unchanged.

## How the choice of builder changes point 4

The Codex comparison is hypothetical. If Codex built on that profile, the share would cross the mark.
The kit's `AGENTS.md` and `CLAUDE.md`
templates keep the five common files and substitute `tools/other-builders.md` (1,282 bytes, nine blocks)
for `tools/claude.md` (1,615 bytes, twelve blocks). With `fact:other-builder` added to the profile,
the extra 196 bytes behind a placeholder refer to the project's test system. That gives 5,845 bytes behind
placeholders and 395 outside the project, or 6,240 of 30,864 bytes in 153 blocks (20.2%). The tool module
`tools/codex.md` belongs to the task list in `scripts/reading.mjs`. The core's own `AGENTS.md` is not in a copy.

For this comparison use the exported `report` in `scripts/applies.mjs` with the same tags, manifest and
Markdown reader as the command below, adding that fact to the project's profile and passing `tool: "codex"`.
The command defaults to Claude. Under point 4 a project whose actual builder crosses a fifth calls for
rendering work. None of the sampled pull requests carried a Codex builder attribution.

## Repeating the count

Run at the revision above with the dated tags file from this report. For the replay, set `manifest` to the
path of a local file containing `Floor: whole. Modules: all.` The script prints rounded KB. Its `measure`,
`cases` and `splits` functions return bytes.

```sh
tags=reports/2026-12-12-when-each-line-applies-c06ca9bf.json
node scripts/applies.mjs "$tags"
node scripts/applies.mjs "$tags" --manifest "$manifest" \
  --is kind:game,kind:screen,fact:public,fact:github,fact:js,fact:claude,fact:codex,fact:cloud,fact:web
```

The core run covers 1,230 of 1,230 blocks in 78 files and the project replay 1,144 of 1,144 in 66 files.
The builder's start covers 156 of 156 for Claude and 153 of 153 for the hypothetical Codex run.
The tags carry forward matching keys from 11 December, following
`scripts/moved.json` for renamed files. The 55 remaining blocks were classified by who needs them.
The numbered entries in `tasks/reviews.md` tell all readers what remains at each point. The reviewers'
exercise itself now belongs to the core. As in the November record each block takes one tag, so the
split list cannot detect every clause for the core inside a shared rule. Those clauses remain for #2599.
