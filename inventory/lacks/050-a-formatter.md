- **A formatter.** *Else:* Biome's formatter and Prettier (MIT, 0 packages of its own). **Keep** without it, on a
  measure the challenge took: over the scripts on `main` (188 files, 38,896 lines), Prettier 3.9.10 on its defaults
  rewrote 15,191 lines into 79,463 and touched 187 files of the 188 (at 120 columns, 12,672 into 54,666), and Biome
  2.6.4 rewrote 24,543 into 89,445; every baseline of the copies and shape checks would read that as new, for a style
  the sessions already keep.
  *Weighed again for #589 (30 November 2026), on each tool's defaults over the 308 scripts of `main` (48,504 lines):*
  Prettier 3.9.10 changed 305 files and 68,369 lines of a diff, Biome 2.6.8 305 files and 93,478, oxfmt 0.80.0 (a
  formatter of the oxc project, which writes Prettier's style, 0.x) 304 files and 55,822: each tool's defaults differ
  from the style the sessions keep (two spaces, 120 columns), so none changes fewer than 304 files, and the owner's
  condition (22 November 2026), that each file a formatter changes is changed by it alone in a pull request of its
  own before it is checked, makes that some 300 pull requests that every open lane's files meet and every baseline of
  the copies and shape checks reads as new. **None is taken in #589's pull request**; the record stands as the measure
  to start from if the owner asks for it, with its first question: the tool's defaults or the style kept.
