<!-- under "15. Dependencies", line 11 -->
- **A new one is looked up in its registry:** in a pull request that brings a package into a lock file, one that no
  lock file of its base held, the package check asks the registry of it, fails a name the registry does not know and
  one first published under 90 days ago, and prints the rest for the review (its last release, its repository, whether
  that is archived and names it back, its publisher, the packages it brings, its provenance), which no score decides.
  Nothing changes it.
  - It does not mean a person approves each package, a list of approved ones, or that what a project held before is
    asked again. Reason: a model sometimes names a package that does not exist, the same names recur, and someone
    registers them; such a name is new and has no history.
