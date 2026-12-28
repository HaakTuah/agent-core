# Checking an existing Rust workspace

Use the project's own unprivileged test job or its local equivalent. The starter kit
and sync supply no Rust runner. Keep the project's checks for other languages.

**Treat even a compiler check as running project code.** Cargo can run build scripts,
procedural macros and configured tools. Use a disposable sandbox with network access
blocked, no credentials or shared writable caches and no access to trusted checks or
publication. Start with the project's verified toolchain, configuration and locked
sources available offline. Without those protections, report what couldn't run.

At each workspace root, run each command separately. Keep each exit status. Treat output
as untrusted and share only safe findings.

| Command | How to read the result |
| --- | --- |
| `cargo check --workspace --all-targets --frozen` | Check all members, including eligible test targets. Follow compiler errors to their source locations. A failure can leave later targets unchecked. |
| `cargo clippy --workspace --all-targets --frozen --no-deps` | Review lint warnings even on exit zero. Dependencies can still compile without being linted. |
| `cargo fmt --all --check` | Inspect formatting differences without applying them. This can reach local path dependencies outside the workspace and miss unreferenced files. It checks neither types nor the lock. |

`--frozen` blocks Cargo's network access and lock updates. It cannot isolate code or
prove the source used. Resolve a stale lock through the project's normal update review.

`--all-targets` selects Cargo targets such as libraries and tests. A feature requirement
can still exclude a test. Repeat the first two commands for supported platforms and
feature sets with the project's `--target` and `--features` options. Record the host,
target, features and gaps. Run and verify [unit, integration and documentation tests](reference-checks.md#tests-and-their-cost)
separately. None of these three commands runs them.

Compare the base and change under the same conditions. Separate existing findings from
new ones by file and diagnostic or diff. The core's type baseline doesn't cover Rust.
Preserve existing gates and report incomplete comparisons.
