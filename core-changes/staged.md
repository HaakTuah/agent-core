# The reviewers' tests

Read in the core by whoever runs or changes the reviewers' staged case: the path
`scripts/staged/review.mjs`.

- **The reviewers are tested** (#307). By default each reviewer in the order (`tasks/roles.md`, "Tools are
  preferences") is given a staged pull request with a fault of each blocking kind planted in it, the staged case
  `review`, with the staged cases each month, and no more often (#1134, point 6).
  The trigger is a verdict of that case that fails: the session that records it adds to the guidelines' worked
  examples one drawn from each fault the reviewer missed, in a pull request that relays the owner's agreement on #307
  as floor rule 3's yes; where the same reviewer misses the same kind again, it files the issue that moves that
  reviewer down the order. It does not mean that a pull request waits for a case to pass, nor that a reviewer leaves
  the order. Reason: every pull request rests on its reviews, and a judge no one tests leans kind. Held by the staged
  case `review` and the look's issue "Staged cases to run", which `scripts/staged.mjs` keeps due monthly; the kinds no
  case plants yet, by no check.
