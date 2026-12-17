- **Readiness evidence** (`scripts/ready-evidence.mjs`, `tests/ready-evidence-test.mjs`). *Runs:* on demand by
  a builder for one GitHub Actions gate. *Else:* GitHub reports the job and its annotations separately.
  Waiting for workflow or check completion (including wait-for-workflows-action and wait-for-status-checks)
  leaves a draft-only refusal red. **Keep** the comparison of that evidence to the trusted gate and expected
  revision. The historical review count estimates rework from job names and skips alone.
