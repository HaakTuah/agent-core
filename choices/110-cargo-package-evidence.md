## Choice: checking locked Rust packages before the build

For [#764](https://github.com/HaakTuah/agent-core/issues/764#issuecomment-8136935987),
[versions](https://github.com/HaakTuah/agent-core/issues/278#issuecomment-8136941095),
[advisories](https://github.com/HaakTuah/agent-core/issues/650) and
[boundaries](https://github.com/HaakTuah/agent-core/issues/3392).

### Criteria recorded before search

Select a maintained way for agent-core to check Rust dependencies in projects with Cargo.toml or Cargo.lock. Share one inventory with version, source, update, architecture and vulnerability checks. Keep Rust code analysis outside this comparison.

1. Account for every locked package exactly once per identity and owner. Distinguish equal names, versions, registries, checksums, Git revisions and paths, including aliases, workspace members, transitive, target, optional, development and build edges. Check agreement with manifests and flag unsupported, missing, stale, malformed or conflicting evidence with a remedy. Never substitute today's resolution.
2. Bind licence evidence to that identity. Evaluate SPDX grouping, AND, OR, exceptions, unknown and missing terms against floor rule 10, including shipped versus tool-only code, notices and recorded exceptions. Detect known vulnerable and malicious exact versions on entry and weekly, with fix or replacement and explicit outages. Separate new failures from existing baseline and advisory follow-up.
3. Zero decisions from build-writable output, zero project or install code executed. No lock changes, credential use, private uploads, uncontrolled network or path escapes. Keep current floor checks. Prove results against applicable earlier licence bugs and common offline synthetic cases, including hostile input. No silent omissions or regressions.
4. Fresh, upgraded, repeated and mixed projects must work on Linux and Windows in cloud sessions, hosted runners and owner environments using the core's verified installation route. No Rust lists means zero new jobs or installations. Distinguish actual runs from assumptions.
5. Require permitted tool licences, known publishers, checked pinned dependencies, current maintenance (first test, release within 12 months and unarchived repository). Prefer platform facilities, then run-only tools, then libraries. Limit custom code to integration and policy. Compare correctness first, then footprint, cold runtime, dependencies, agent usability, automated checks, documentation, access, upkeep and exit costs. No new purchases. Keep licence suites inside 240 seconds on Linux and 450 on Windows and check wait within 1,200 seconds. Report unmeasured costs.

### Long list

On 28 December 2026 searched the web, npm and crates.io for Cargo.lock readers, Rust inventory and SPDX checks,
and package vulnerability and malware data. Compare complete routes including the same
core policy and advisory join.

- Keep [Cargo metadata](https://doc.rust-lang.org/cargo/commands/cargo-metadata.html) with the existing TOML reader. The platform resolves workspace owners and typed edges. Wrong if safely isolated resolution and independently verified inputs cannot be obtained.
- Keep [smol-toml](https://github.com/squirrelchat/smol-toml/releases/tag/v1.9.1) alone for the plain option. Already installed. Wrong if checking freshness and workspace ownership requires our own resolver.
- Keep [Syft](https://github.com/anchore/syft/releases/tag/v1.58.0) (found) with its [Cargo cataloger](https://github.com/anchore/syft/blob/v1.58.0/syft/pkg/cataloger/rust/parse_cargo_lock.go). Machine-readable sources without running Cargo. Wrong if a graph edge is invented or an unread lock looks empty.
- Drop [cargo-deny](https://embarkstudios.github.io/cargo-deny/checks/licenses/index.html) as the decision maker on fact. It can infer missing licence terms from files by confidence. Rule 10 requires an explicit reading in that case. Using its SPDX and [advisory](https://embarkstudios.github.io/cargo-deny/checks/advisories/index.html) checks alongside the policy would still need independent source joins and malware coverage.
- Drop [cargo-audit](https://github.com/RustSec/rustsec/blob/main/cargo-audit/README.md) and [rustsec](https://docs.rs/rustsec/latest/rustsec/) alone on fact. The [advisory database](https://github.com/RustSec/advisory-db) covers crates.io and gives neither licence evidence nor private origin verification. The command needs special handling even for a missing lock.
- Drop [cargo-lock](https://docs.rs/cargo-lock/latest/cargo_lock/) on fact. Unstable CLI, library needs a Rust build. Neither resolves manifest agreement. [cargo_metadata](https://docs.rs/cargo_metadata/) wraps the platform command and adds that build.
- Drop [cargo tree](https://doc.rust-lang.org/cargo/commands/cargo-tree.html) and [cargo-cyclonedx](https://github.com/CycloneDX/cyclonedx-rust-cargo/tree/main/cargo-cyclonedx) on fact. Their formatted tree and bill of materials still need raw checksums and unused rows.
- Drop [cargo-license-notices](https://docs.rs/crate/cargo-license-notices/latest) on fact. Its first version on 23 December fails rules 7 and 15. [cargo-heather](https://crates.io/crates/cargo-heather) and [lisensor](https://crates.io/crates/lisensor) only check source notices.
- Drop [Trivy](https://github.com/aquasecurity/trivy/blob/main/docs/guide/coverage/language/rust.md) as a combined check on fact. Its Cargo matrix lacks licence coverage. Drop [OSV-Scanner](https://github.com/google/osv-scanner/blob/main/docs/license-scanning.md) for licence decisions on fact. Its source is deps.dev, separate from the verified package. Its offline advisory use remains a question below.
- Drop [Exscalibur's Rust analyser](https://www.npmjs.com/package/@scatool/analyzer-plugin-rust) on fact. The PURL loses source and path and it cannot distinguish dependency kinds. Drop [tool-code](https://www.npmjs.com/package/@crewhaus/tool-code) as a complete route on fact. The documented lock integrity field covers neither Git nor paths.
- Drop [cdxgen](https://github.com/CycloneDX/cdxgen) including the npm fork as a replacement on constraint. A generated bill still needs reconciliation with the raw lock and the original verified sources. Drop [code-audit](https://www.npmjs.com/package/@modular-intelligence/code-audit), [cve.now](https://www.npmjs.com/package/cve.now) and [rust_secure_dependency_audit](https://crates.io/crates/rust_secure_dependency_audit) as substitutes on constraint. A vulnerability or supply-chain score cannot establish the exact licence from the locked source.

### What each would keep

Keep manifests and locks for installation, alerts and update proposals. [Configuration](https://doc.rust-lang.org/cargo/reference/config.html)
can name wrappers and credential providers. Isolate pinned tools and inputs from the
checkout, build output, ancestor settings, credentials, environment and network.
Require verification for rewrites, paths and unknown registries. Keep rule 7.

| Job | Frozen Cargo and raw lock | Static routes |
| --- | --- | --- |
| Aliases, inheritance, features, targets | Resolve and compare owners and rows | No full resolver |
| Manifest agreement | Reject required lock changes | Unproved |
| Source, publisher and signature | Verify separately against [index](https://doc.rust-lang.org/cargo/reference/registry-index.html), archives and publisher | Same |
| Licences and notices | Verified terms, rule 10 and approvals | Same |
| Advisories | Verified public versions with #650 | Same |

### Identical hard trial

On Linux x64 at bfccb6665, using synthetic inputs, no project code, no network,
empty homes and a directory feed made for the trial. No lock changed.
Run each with a root ember, checker as a workspace member and development dependency,
ink as an alias for local cinder 1.0.0 (MIT), optional rain, build kiln and cfg(windows)
snow. Checker also uses registry cinder 1.0.0 (GPL-3.0-only) and 2.0.0 (MIT OR Apache-2.0).
Eight nodes, seven edges. A decoy target/metadata.json contains no packages.

Use v4, then v3, add an npm lock, inject an MIT claim in the lock, or change the
fixture’s vendor manifest alone to MIT while leaving its advertised checksum unchanged.
The other 13 runs each change one thing. Remove the lock, empty it, write invalid TOML
in the lock or root manifest, set lock version 999, repeat a package, omit a registry origin,
make an edge ambiguous, change a path version in the lock, break a checksum's syntax or
value, append an unused registry package, or append Git and mirror namesakes.
The old licence check read zero Rust packages throughout. An npm-only control never
entered a Rust reader. Median local wall times for the 18 Rust inputs are descriptive.
Fresh external processes, resident Node.

- [Cargo](https://github.com/rust-lang/cargo) (upstream source MIT or Apache-2.0, [2026 release](https://github.com/rust-lang/rust/releases/tag/1.99.1)) with rustc, both Debian 1.85.1, via its signed trixie index. Ran `cargo metadata --format-version 1 --frozen --all-features` from an empty directory with a private offline home and trusted directory source. Median 26 ms. It refused all 13 defects, preserved eight packages and seven typed edges in the other five, ignored the forged lock licence and returned no checksums. **The substituted vendor declaration changed the reported licence.** Its source must be verified separately. Without isolation and independently verified archives, metadata cannot decide a licence.
- [smol-toml](https://github.com/squirrelchat/smol-toml) 1.9.1 (BSD-3-Clause, 9 October) through scripts/toml.mjs, Node 26.15.1. Median 1.5 ms for lock and six manifest reads. It kept distinct sources and checksums, including both extra namesakes, and showed the duplicate instead of collapsing it. Missing files and invalid TOML surfaced. Empty TOML is valid. Neither stale resolution nor a forged licence field produces a syntax error.
- [Syft](https://github.com/anchore/syft) 1.58.0 (Apache-2.0, 16 December, verified release checksums), `syft scan dir:. --override-default-catalogers rust-cargo-lock-cataloger -o syft-json` on each synthetic directory with update checks off. Median 1199 ms. It kept distinct sources and digests but produced **eight** edges, adding registry cinder 1.0.0 to ember beside its local namesake. Zero licences, zero exit status on all 18, eight packages for nine rows with one duplicate, none for missing, empty and malformed locks. Binary 92,860,576 bytes against Cargo’s 23,894,976 excluding compiler and libraries. TOML adds no packages.

All three upstream projects showed active repositories and recent releases. The Debian
pair stands in for a current, pinned platform install. No Windows, runner, owner machine,
production setup, complete suite timing, network, signature or total cost claim follows.

### Independent comparison

The blind pick: Use smol-toml to read the committed lock and manifests as data, reconcile every row by owner and source against verified package evidence, reuse the floor’s SPDX policy and feed only proven crates.io identities to offline OSV-Scanner. This keeps Cargo away from untrusted configuration and preserves every locked row even when a feature is inactive. Block unresolved identities or coverage gaps with a remedy.

I proposed frozen metadata for ownership. The reader preferred static checks. A first rerun with ink inherited
from workspace.dependencies saw only Cargo reject an incompatible requirement and only
Cargo fail with no feed or cache. A seeded join by name, exact source, version and lock
got the expected two public findings in all three arms. The shipped first release failed
rule 10, the second passed and both passed as tools. These were component checks.

Looked for: On 28 December 2026 I searched the web, crates.io, docs.rs, npm and GitHub for offline Cargo graphs, lock and manifest readers, SPDX and advisory tools. Missing are [CargoScope](https://github.com/HarpeLm/CargoScope) for static inventory, licences, versions and RustSec/OSV including malware, [resolvo-cargo](https://docs.rs/resolvo-cargo/latest/resolvo_cargo/) for resolution and feature selection without Cargo, and [crakit](https://docs.rs/crate/crakit-core/0.1.0) for offline graphs and OSV. Smaller candidates are [cargo_toml](https://crates.io/crates/cargo_toml) for typed manifests, [cargo-sift](https://docs.rs/cargo-sift/latest/cargo_sift/resolve/) for offline membership, [guppy](https://docs.rs/guppy/) and [krates](https://docs.rs/krates/) for metadata graphs, [Microsoft Component Detection](https://github.com/microsoft/component-detection/blob/main/docs/detectors/rust.md) for cross-language inventory, [ol](https://github.com/guitarrapc/ol) for offline licence reports, and [crates-index](https://crates.io/crates/crates-index) or [cargo-local-registry](https://doc.rust-lang.org/cargo/reference/source-replacement.html#local-registry-sources) to stage index or archive evidence.

Drop the three closest alternatives on a fixed constraint. Each falls short of rule 15’s 90 days for a new package. CargoScope’s [first release](https://github.com/HarpeLm/CargoScope/blob/main/CHANGELOG.md) was 14 November (registry API returned 404 here), [resolvo-cargo](https://crates.io/api/v1/crates/resolvo-cargo) first published 26 October, [crakit-cli](https://crates.io/api/v1/crates/crakit-cli) 25 December. Reassess against the common inputs if eligible later. Drop the others on scope. The smaller readers respectively cover manifests, an intentionally conservative live set or an already resolved graph. Component Detection prefers build SBOMs and can skip the lock, ol requires resolved input, and index or feed preparation alone cannot prove provenance. No trials of these tools.

I accept these drops, with CargoScope’s registry age still unverified.

**Case against.** Freezing a different effective config can change sources. Account
for settings, patches, targets, features, yanks, workspace and pinned tools. Neither
source ID nor checksum proves provenance. Only Cargo used a feed. Fixed paths, unused
Git and mirror rows, a duplicate on removing a source and a seeded map prove little.
The npm control skipped Rust. Try the blind comparison, real archives, moves, typed
edges, licence exceptions, namesakes, shipping changes, a real matcher and missing
feeds. Replay #2100 and #2608 despite open work.

### Answer and repeat trials

Pack the two registry crates with Cargo.toml and src/lib.rs under name-version, gzip
the tar files and put SHA-256 of the compressed archives in the lock and a local
registry index. Point Cargo’s trusted replacement source there. For the static check,
compare index, lock and archive digest before reading declarations. Check known
owners, tables and aliases with the guarded reader. Use npm 11.19.1’s semver 7.8.5
(ISC) for the two explicit equality requirements only.

- Both checks matched all seven edges by owner, alias, destination, kind and target and
  distinguished all eight identities. Both refused =3.0.0, a missing archive and changing
  byte six of its gzip header without updating the digest. Syft returned eight edges and
  success on all ten inputs. This supports the blind proposal for restricted exact
  inputs. It proves neither complete edge validation nor arbitrary resolution. Cargo’s
  [bare 1.0.0](https://doc.rust-lang.org/cargo/reference/specifying-dependencies.html)
  can include 1.1.0. npm’s comparator said false. Do not apply it to Cargo requirements.
- Moving ink changed the owner path without a lock change. Fixture keys including lock,
  path and shipping status prevented inherited approvals, notices and baselines on a move
  or promotion to shipment. No actual enforcement tested. Rain’s edge disappeared without
  all features. Linux filtering lost the Windows edge, Windows filtering kept it.
  All showed eight packages. No proof for every build or feature combination.
- The harness stopped on an inert setting, outside path and reachable alternate registry.
  A controlled paths override caused a collision when applied and success when ignored
  from outside. A local patch also collided. Cargo accepted a locked yanked version.
  Validate effective settings and yanks separately. Keep [IDs opaque](https://doc.rust-lang.org/cargo/commands/cargo-metadata.html#output-format).
  Never run project commands or credentials to establish equivalence.
- A file-only licence gave a null expression. The core predicate refused missing, unknown,
  malformed, WITH alone and ungrouped mixed operators. It accepted a permitted alternative
  on either side of OR with an exception and `(GPL-3.0-only OR MIT) AND ISC`. This is
  no complete SPDX parser. npm data and font namesakes admitted CC-BY-4.0 and OFL-1.1.
  Explicit ordinary code classification rejected both. Require exact classification
  and the rule 10 reading for missing expressions.
- [OSV-Scanner 2.8.0](https://github.com/google/osv-scanner/releases/tag/v2.8.0)
  (Apache-2.0, 17 December, verified provenance, 62,714,016 bytes) read synthetic
  osv-scalibr/crates.io/all.zip via `scan source --offline --format json --all-packages -L Cargo.lock`.
  A SEMVER advisory from 1.0.0 fixed at 1.0.1 and a MAL record naming 2.0.0 matched
  their versions. No hits on fixed, 1.0.0-beta.1 or another name. Local only gave
  status 128. The raw lock gave a mirror the public hit and merged namesakes. Missing
  and malformed data gave status 127 with clean-looking JSON. An empty ZIP passed.
- Projecting only verified public rows to a disposable lock matched the five expected
  name/version sets. Both hits survived a move. Only the second remained on alternate
  registry, missing and altered archive trials. Preserve those gaps. The archive name
  was fixed to cinder. Before wider use check exact names, versions and digests, status
  and complete results. [Offline mode](https://google.github.io/osv-scanner/usage/offline-mode/)
  lacks commit matching. Keep private identifiers away from lookups.

The upstream Rust 1.99.1 certificate failed local verification. Review binary terms
including OpenSSL and GPLv2 with linking exception separately. No external installation
is approved by this trial. The legacy controls including #2100 and #2608 remain in
the [licence inventory](../inventory/checks/140-licences.md).

The judgment: The proposal stands for staged implementation. Use the core’s guarded smol-toml for a reporting-only inventory first, preserving original field types, every locked row and unresolved owners. The blind approach matched seven edges for known paths and exact requirements. It leaves general resolution unproved, and Syft invented an eighth edge. Require isolated frozen Cargo metadata reconciled with the lock, verified source bytes and the effective build inputs before trusting resolution. A path move preserved the lock and a substituted feed changed a licence. Apply rule 10 to verified terms and actual use per identity. Choose offline OSV-Scanner only for a protected list of independently verified crates.io names and versions. It matched both seeded findings there, misattributed a mirror on the raw lock and passed an empty database. Require trusted fresh complete data, checked status and full result reconciliation. Report every unsupported source or missing proof with a remedy. Keep verified installation, platform and upgrade trials, replay, enforcement, notices, baselines, entry and weekly response and all remaining #764, #278, #650 and #3392 work open. No review or release hold changes.

Use the guarded reader for committed evidence and the existing licence report.
No added tool, account or job. Keep approval tied to verified content, owner,
origin, role and terms. Require complete effective inputs and isolated Cargo for semantic
decisions. Keep the public matcher conditional on verified installation and fresh complete
[advisory data](https://google.github.io/osv.dev/data/), including
[malware](https://osv.dev/vulnerability/MAL-2026-22222). Coordinate entry and the planned
weekly response with #650. Neither is implemented here. Replacing either external tool
requires platform pins and these trials again. The shared inventory remains independent.

Reopens it: One wrong or silently missing identity, owner, dependency, licence or finding, one decision from altered build output, or one supported platform without safe verified installation.
