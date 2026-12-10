# The core's own reviews

Read in the core by whoever readies a pull request that changes a Markdown file: the paths `*.md`.

- **The host's review is measured** (#2387). By default a pull request of the core gets the reviews `tasks/reviews.md`
  names, and no session asks the host's own code review, Copilot's on GitHub. The one condition that changes it: until
  ten notes stand on #2387, the builder of a pull request whose changed files are all Markdown, once it marks it ready,
  asks Copilot's review (`tools/copilot.md`, "*On the host:*") and, before the merge, notes on #2387 the pull request
  and the review's points: how many it gave, of them how many were rightly mended, moved out to an issue and refuted,
  and how many no other reviewer made; where the host refuses the request, or gives no review within point 2's twenty
  minutes there, the note says so. Once ten notes stand, #2387's rule is written from them in a pull request of its
  own. It does not mean that the host's review holds a merge or is waited for past those twenty minutes, nor that a
  pull request with any other file asks it. Reason: elsewhere the host's review alone found texts that said different
  things on pull requests of documents alone, and no one has counted what it finds on the core's. Held by nothing yet:
  its check is #2518.
