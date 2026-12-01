- `scripts/job-holds.mjs`, with `tests/job-holds-test.mjs`: fails a job of the core's own workflows that checks out a
  pull request's change while it holds a secret or a permission that writes, save one listed with why none of the
  change's code runs there, and a step that runs a project's own code (its checks, the daily try's run) where its job
  holds anything, unless that code runs as a user of the job's own, in no group, with an empty environment, the runner's
  home closed, in a job that may not write (floor rules 2 and 18). *Runs:* in the tests, any session. *Else:* zizmor's
  audits, which the workflow check already runs, read a token kept past its step, permissions wider than a job's and
  untrusted text in a script, none what a job holds beside code it did not write, so taken as they are; none other
  known. *Bugs:* 0. **Keep:** nothing fits.
