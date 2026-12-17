# Checking a published build

Use either comparison in an existing project test. The rule in
[`tasks/users-data.md`](../tasks/users-data.md) also covers packages, stores and downloads.
These helpers cover particular observations. They never publish, fetch, send reports or change settings.

## The parts list

Use the project's maintained generator on the actual build inputs. For example, for a matching
npm production tree, `npm sbom --omit=dev --sbom-format=cyclonedx` writes JSON to standard output.
Check the generator's success and validate the list with the project's tools before publication.
Check the parts actually shipped, including any outside that tree. Inspect what may safely be
shared. Lists can contain private names, paths or addresses. Keep sensitive output out of logs.

Keep this run's generator result (`status` and the original `stdout` Buffer, up to 16 MiB).
Regenerating can change timestamps and identifiers. Where the list ships as a release asset,
use the project's trusted release record to identify the exact published release. Read it with
the project's existing client, for example GitHub's `GET /repos/{owner}/{repo}/releases/{release_id}`.
Use a complete asset list. For another host supply equivalent observed fields where available.

```js
import { buildParts, githubReporting } from "./core/scripts/build-parts.mjs";

console.log(buildParts(audience, releaseId, generated, release));
```

Derive `audience` from access to this build. Use `"owner"` only for exclusive access and
`"shared"` for everyone else, including a public download from a private project.
For shared builds the check needs a matching numeric release ID, `draft: false` and among
up to 1000 assets an `uploaded` asset of the right size with the exact `sha256:` digest.
It compares bytes only. Review the binding to this run, generator, coverage and other channels
separately. A missing digest leaves the match unproved. No particular host or attachment is required.

## The reporting link

For a public GitHub repository using the direct private reporting link, have the product test
read the destination of its visible **Report a vulnerability** control. Do not follow or log
the link. Read the repository independently from the project's trusted coordinates, using
`GET /repos/{owner}/{repo}`. Where available, read the same repository's
`GET /repos/{owner}/{repo}/private-vulnerability-reporting`. Keep sign-ins away from the
product test and untrusted builds. Pass only observations across that boundary.

```js
console.log(githubReporting(repository, observedLink, setting));
```

This checks the exact `https://github.com/{owner}/{repo}/security/advisories/new` target
against `full_name`. It reports the host's boolean `enabled` separately. Disabled or unreadable
(pass `undefined`) calls for review. A setting alone cannot show what a user sees.
For private repositories skip both observations and supply just the repository. Never add
a personal address. Review visibility, wording, other paths and the limited fallback for
people under [floor topic 9](../floor/topics/weaknesses.md#reporting-a-weakness).
