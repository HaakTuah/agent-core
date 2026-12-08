# The floor, by topic: licences

Read before a task adds or updates a package, a font, an image, a sound, a data set or a model's weights, or writes a
person's or a company's name, and by a security review: the kinds `licence`, `update`, `dependency` and
`security-review`.

**10. Licences: free to use, kept that way.**
- What ships, or is built into it (every package, the ones it pulls in included, every font, image, sound and data
  set, and a model's weights), is under MIT, MIT-0, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, 0BSD, CC0-1.0,
  Unlicense, Zlib, BlueOak-1.0.0, Python-2.0, PostgreSQL, BSL-1.0, ICU, Unicode-3.0, Unicode-DFS-2016, CC-BY-3.0 and
  CC-BY-4.0 (for data and assets), OFL-1.1 (for fonts), or the public domain; never copyleft (GPL, LGPL, AGPL, MPL,
  MS-PL, EPL, CDDL, CC-BY-SA).
  - A model's weights count among data and assets: CC-BY-3.0 and CC-BY-4.0 hold for them as for a data set.
  - What a project already shipped under MS-PL when it took this rule is reported, not failed.
- Its notices are kept in a third-party notices file that ships.
- Tools that only run, nothing of which ships, may carry any licence the Open Source Initiative approves; a tool's code
  never moves into what ships without passing the first list.
- Never, in either: non-commercial or no-derivatives terms, source-available terms (BSL, SSPL, Elastic, Commons
  Clause), or no licence.
- A check on every PR fails one that adds or updates a package, or a model's weights, to a licence off its list.
  - One the owner wants anyway waits for the owner's yes, and so does a package that ships under a licence only a
    reading by hand gives.
  - A tool that only runs, under a licence on the tools' list that only a reading by hand gives, waits for no yes: that
    reading, recorded in the config in place of the owner's words and read by the pull request's code review, stands
    for it (#1632). Reason: such a tool's yes asked the owner what the list already answered.
- The owner's own work carries no licence but the terms the owner gives it, all rights reserved: never add or change
  them unasked.
  - It does not mean that a product its owner sells may hold no file of the owner's own terms: such a file, asked for
    by the owner, is those terms. Reason: one reading took this line as standing against a licence file for a product
    that is sold.

**11. Nothing personal, ever: the names allowed.** Read before a task writes a person's or a company's name.
- Excepted: the GitHub account in the repository's own address; the name and address GitHub itself writes as the
  author of a commit it makes and signs (a merge, an edit on github.com), from the profile of the account that acts,
  where its owner keeps them there; the company name a project is sold under, naming no person; and, since an
  account's name can change, a copyright holder's name, a person's or a company's, that the holder alone types into
  `LICENSE` or `NOTICE` at a repository's root (a sync carries the core's into its copy), no session told it or
  writing it otherwise, and nothing else there.
