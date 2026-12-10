# The core's own reviews

Read in the core by whoever readies a pull request that changes a Markdown file: the paths `*.md`.

- **The host's review is measured** (#2387). By default a pull request of the core gets the reviews `tasks/reviews.md`
  names, and no session asks the host's own code review, Copilot's on GitHub. The one condition that changes it: until
  ten counts stand on #2387, the builder of a pull request whose changed files are all Markdown, once it marks it ready,
  asks Copilot's review by the call `tools/copilot.md` gives ("*On the host:*"), though the ruleset asks it too, and
  goes on. Where that review stands on the pull request (`pulls/<n>/reviews`), the builder answers its points as a
  reviewer's that block nothing and, once the pull request merges, notes one count on #2387: the pull request, how many
  points the review gave, of them how many were rightly mended, moved out to an issue and refuted, and how many no other
  reviewer made. A pull request with no such review is no count and gets no note. Once ten counts stand, the builder of
  #2387's line writes its rule from them in a pull request of its own, which takes this rule out with its entries in
  `scripts/holders/` and `reports/unheld/`. It does not mean that the host's review holds a merge or is waited for,
  that a pull request with any other file asks it, nor that a session buys or turns on a licence the host asks for, the
  owner's alone (floor rule 14). Reason: elsewhere the host's review alone found texts that said different things on
  pull requests of documents alone, and no one has counted what it finds on the core's. Held by nothing yet: its check
  is #2518.
