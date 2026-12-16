- `tests/header-imports-test.mjs`: compares explicit lists of sibling modules in core script headers with
  direct imports (#1968). *Runs:* the core's suites and any session by hand. *Else:* GitHub has no check for
  this wording. A custom lint rule would need the same comparison. *Bugs:* 0. **Keep** the test small by reusing the
  shape check's JavaScript readers.
