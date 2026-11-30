- **A formatter.** *Else:* Biome's formatter and Prettier (MIT, 0 packages of its own). **Keep** without it, on a
  measure the challenge took: over the scripts on `main` (188 files, 38,896 lines), Prettier 3.9.10 on its defaults
  rewrote 15,191 lines into 79,463 and touched 187 files of the 188 (at 120 columns, 12,672 into 54,666), and Biome
  2.6.4 rewrote 24,543 into 89,445; every baseline of the copies and shape checks would read that as new, for a style
  the sessions already keep.
  *Weighed again for #589 (30 November 2026), on each tool's defaults over the 308 scripts of `main` (48,504 lines):*
  Prettier 3.9.10 changed 305 files and 68,369 lines of a diff, Biome 2.6.8 305 files and 93,478, oxfmt 0.80.0 (a
  formatter of the oxc project, which writes Prettier's style, 0.x) 304 files and 55,822. Each tool's defaults differ
  from the style the sessions keep (two spaces, 120 columns), so each changes nearly every file. The owner's condition
  (22 November 2026), a file changed by the formatter alone in a pull request of its own first, is one pull request
  that holds the formatter's changes and no other change (the stand-in's reading, sure), not one for each file.
  **Taken: oxfmt, on its defaults** (the smallest diff of the three, from the maker of the linter taken above, so its
  program installs as the linter's does; unsure, a reading of the measure, not the owner's word; it is 0.x, so a version
  that changes its style makes the check fail most files and is mended in a pull request of its own that holds the
  formatter's changes alone, which the versions workflow's update is then to say). Its adoption is two
  pull requests after this one, each a point of #1758: first the one that holds oxfmt's changes alone, then the one
  that installs it, writes its config and turns the check on, which fails a file it would change. Every open lane's
  files meet the first, so it is merged at a moment the orchestrator picks, with the other lanes brought up to date.
