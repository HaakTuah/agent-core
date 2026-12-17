- **Readiness evidence** (`scripts/ready-evidence.mjs`, `tests/ready-evidence-test.mjs`). *Runs:* on demand by
  a builder for one GitHub Actions gate. *Else:* GitHub reports the jobs and PR transitions separately.
  Waiting for workflow or check completion (including wait-for-workflows-action and wait-for-status-checks)
  can mistake an earlier pass for current evidence. **Keep** the comparison of the workflow, jobs, checks
  and ready events to the expected revision. The historical review count estimates rework from job names and skips alone.
