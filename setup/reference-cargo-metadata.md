# Compare a frozen Cargo run with a committed lock

Use this optional report to locate differences before reviewing a build. The existing
[licence report](reference-checks.md) inventories committed Cargo lists without this input.

## Prepare one run

Use only an authorised, disposable, isolated environment with a pinned toolchain and
independently verified inputs. Stage the exact project commit at a known root with no
build output. Check effective settings, ancestor configuration, patches, replacements,
wrappers and paths. Block networking, credentials and access to shared writable caches.
Cargo flags alone cannot enforce isolation. Keep the report and diagnostics private.

Use the owning workspace manifest. For example, from a clean directory with trusted
configuration and a prepared offline source, the producer can run

```sh
cargo metadata --manifest-path /isolated/project/app/Cargo.toml --format-version 1 --frozen --all-features > run.json
```

Check the command succeeded and the lock stayed unchanged. Discard failed output.
Record the exact inputs and options separately. Repeat for the actual supported builds
and feature selections. All features may conflict or differ from what ships.

## Read the report

On the trusted checking side, with the core's locked packages already installed, run
from the project root at the same commit. Redirect a private regular file outside
the checkout. Use a shell with input redirection, such as Bash or cmd.exe.

```sh
node core/scripts/cargo-metadata.mjs app/Cargo.lock /isolated/project < /private/run.json
```

Use the file's actual private location in the redirection. The second argument is
the producer's absolute **checkout** root. For a root workspace use `Cargo.lock`.
Use Git spelling for the lock and canonical absolute paths in the supplied run
(Unix or Windows drive paths, no trailing separators). The reader maps the selected
lock's directory to `workspace_root`. Each local package needs a committed manifest at
its reported path with the same name and an explicit matching version. Missing or
inherited versions remain unresolved. Verify those separately in the owning workspace.
It never opens paths from metadata. Repeat separately for each lock.

For this invocation, `resolve.root` must name the exact workspace member at the
selected manifest when it declares a package. A virtual workspace requires an
explicit `null` root. The report supports members only under `workspace_root`.
If a member belongs to the workspace from a sibling directory, verify membership,
ownership and the frozen graph independently, even within the same checkout.
The report refuses that layout. It still compares local dependencies outside the
workspace directory when they are in the checkout and are not members.

- Exit 1 means no comparison. Check the selection, the committed inventory and
  [format 1](https://doc.rust-lang.org/cargo/commands/cargo-metadata.html#output-format).
  Use one UTF-8 JSON file up to 4 MiB with a resolution graph. Duplicate identities,
  missing nodes, inconsistent destinations and unread lists or dependency declarations
  prevent comparison. A readable requirement alone cannot establish a lock match.
  Package names must use the lock reader's supported spelling of 1 to 64 ASCII
  letters, digits, hyphens or underscores. Each major, minor and patch number must
  fit an unsigned 64-bit integer.
- Exit 0 means a report was produced, including when discrepancies remain. Positions
  start at one within the lock's package tables and the JSON packages array. A lock-only
  row can reflect another feature set. For a metadata-only package check the name,
  exact version including build metadata, source string and owning lock before updating.
- Even full agreement compares only recorded fields. A null source leaves the actual
  path and owner unresolved. Check the effective graph, source bytes, archive checksums,
  licences, notices and advisories independently. The reader cannot authenticate the run,
  establish lock stability or say which dependencies were built or shipped.

## Compare direct dependencies

Each pair runs from one package to its direct dependency. Both endpoints must
agree by name, exact version and source field. The report follows the supplied
package IDs, counting multiple aliases for the same destination once per parent.
It compares no dependency kinds, feature conditions or manifest requirements.

For example, suppose the lock says `panel` uses `canvas` and `canvas` uses `paint`.
If the supplied graph says `panel` uses `paint` instead, all three packages can
still agree. Only one pair appears in both, one in the lock alone and one in
metadata alone. Check feature and target selection for omitted dependencies.
For extra pairs, check that the run used the selected lock and effective settings.

A lock reference must identify one row in that lock by its literal name, name
and version, or `name version (source)`. A missing or ambiguous match or a
package with `replace` leaves the pair comparison unresolved. Package counts
remain available. Start at the reported lock row and verify the references and
any replacements against the isolated Cargo run.

## Review licence claims

For each package matching a lock row by name, version and source, the report screens
the supplied `license` expression against [rule 10](../floor/topics/licences.md)
as ordinary shipped code. It counts three outcomes.

- **Fit** means the existing licence check found an alternative that fits this use.
  The check cannot validate all SPDX syntax or establish permission.
- **Missing** means absent or null, including a file-only declaration. The reader
  never opens `license_file`.
- **Outside or unreadable** includes terms outside the list, unsupported expressions,
  non-text values and expressions over 4096 characters. The comparison still runs.

For each gap the first lock row and corresponding metadata package are given in
lock order. Check every package, including unmatched ones, against verified sources
and actual use. Review notices and any required owner approval separately.
