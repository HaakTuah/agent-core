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
can still exclude a test. Repeat `cargo check` and `cargo clippy` for each supported build,
matching its packages, Cargo targets, platform (`--target`) and features. `--features`
alone leaves defaults enabled. Use `--no-default-features` when the build disables them.

Cargo can combine features across workspace members. If another member enables `std`,
a workspace check can miss errors in code built only without it. Check such packages
separately. For example, if `common` supports `alloc` without defaults, replace
`--workspace` in both commands with `-p common --no-default-features --features alloc`.

Record the host, selections and gaps. Run and verify
[unit, integration and documentation tests](reference-checks.md#tests-and-their-cost)
separately. None of these three commands runs them.

Compare the base and change under the same conditions. Separate existing findings from
new ones by file and diagnostic or diff. The core's type baseline doesn't cover Rust.
Preserve existing gates and report incomplete comparisons.

## Compare one registry archive offline

From the checkout root, use a **separately verified core** with its locked TOML reader
already installed. Use trusted Node and Git in a clean, unprivileged environment without
network, credentials or project-controlled tools. This optional command runs no Cargo
and installs nothing.

Prepare two regular files in a private local directory outside the checkout. Keep the
directory and files immutable and inaccessible to the project and build. Use no links,
including in parent directories. Set `proof` to its canonical absolute path (up to 4096
characters) and `core` to the trusted core directory. In a POSIX shell run

```sh
CORE_CARGO_EVIDENCE="$proof" node "$core/scripts/cargo-archive.mjs"
```

- `package.crate` holds the original compressed archive, 1 byte to 16 MiB.
- `reference.toml` holds exactly these eight fields in UTF-8 (8192 bytes maximum).
  Replace the placeholders and example identity. From a trusted review of this revision,
  take the full commit and lock blob IDs, exact Git path and one-based position among
  **all** `[[package]]` rows. Include the full version, even build metadata.
  Independently authenticate the registry and its index record for that identity.
  Use its `cksum` (64 lowercase hex digits). Never derive it from the candidate lock,
  archive, project files or build output. Without independent evidence report the gap.

```toml
commit = "<full HEAD commit ID>"
blob = "<full Git blob ID for this Cargo.lock>"
lock = "Cargo.lock"
row = 2
name = "cinder"
version = "1.0.0"
source = "registry+https://github.com/rust-lang/crates.io-index"
checksum = "<independent registry SHA-256>"
```

Exit zero means only that the supplied bytes, reference and pinned row agree. A false
reference can agree too. Check the provider, publisher, effective sources, resolution,
archive contents, actual build inputs, licences and advisories separately. No policy
decision follows. A nonzero exit gives a remedy. Use a complete committed inventory,
a lock of version 3 or 4 beside a manifest and a literal `registry+https://` or
`sparse+https://` source in canonical URL form without credentials, query or fragment.
Recheck after any revision change. Keep all evidence private.
