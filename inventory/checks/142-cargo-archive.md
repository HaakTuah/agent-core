- `scripts/cargo-archive.mjs`, `tests/cargo-archive-test.mjs`: compare one supplied archive with
  the committed Cargo inventory and an independent registry checksum. *Runs:* manually, offline.
  *Else:* [Cargo package evidence](../../choices/110-cargo-package-evidence.md) compared Cargo,
  smol-toml and Syft. Frozen metadata omitted digests and could reflect substituted sources.
  **Keep** Node's SHA-256 and the shared TOML reader. Joining a pinned row to separate evidence
  is specific to the core. *Limits:* the caller authenticates the reference. A digest match
  establishes neither the archive contents nor the source the build used.
