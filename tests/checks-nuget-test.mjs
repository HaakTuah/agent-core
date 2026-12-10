// Tests of the NuGet check as scripts/checks.mjs runs it (the part nuget; #376), on the scratch projects of
// scripts/checks-scratch.mjs and stand-ins for dotnet and nuget.mjs: each new package is looked up first, then the look,
// fetching or restoring nothing where nothing NuGet reads changed; a restore whose dotnet is lacking did not run; each
// project is restored into a folder of its own and read at once; and no restore runs unless the code is proven the
// repository's own. What the rest of checks.mjs does: checks-test.mjs. Git, bash and Node's own modules.
//
//   node tests/checks-nuget-test.mjs
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { checksScratch } from "../scripts/checks-scratch.mjs";
import { mended } from "../scripts/mend.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { tmp, env, git, project, run, inWorkflow, gitAlone } = checksScratch("checks-nuget-test-");

// the NuGet check looks first: each new package is looked up against the base, and where the look says nothing NuGet
// reads changed, nothing is fetched or restored
{
  const dir = project({ "web/package.json": "{}\n" });
  const base = git(dir, "rev-parse", "HEAD");
  fs.writeFileSync(path.join(dir, "README.md"), "# p\n\nMore.\n");
  git(dir, "commit", "-q", "-am", "a doc");
  const nuget = run(dir, ["nuget", "--nuget", "checks/licences.json"], { BASE_SHA: base });
  ok(nuget.status === 0 && new RegExp(`^ran nuget-look\\.sh BASE=${base} CONFIG=checks/licences\\.json$`, "m").test(nuget.out) && !/^== (Every locked|Restore)/m.test(nuget.out), "nuget: where its look says nothing NuGet reads changed, nothing is fetched or restored", nuget.out);
  ok(new RegExp(`^ran lookup\\.mjs \\[checks/licences\\.json --nuget\\] .*LOOKUP_BASE=${base}`, "m").test(nuget.out) && nuget.out.indexOf("ran lookup.mjs") < nuget.out.indexOf("ran nuget-look.sh"), "nuget: each new package is looked up first, against the base, before the look, which may restore", nuget.out);
  fs.writeFileSync(path.join(dir, "fails.txt"), "lookup.mjs");
  const looked = run(dir, ["nuget", "--nuget", "checks/licences.json"], { BASE_SHA: base });
  ok(looked.status === 1 && /^ran nuget-look\.sh/m.test(looked.out) && /1 of 2 checks failed/.test(looked.out), "and a failed lookup fails the run, the look still running after it", looked.out);
  const advised = run(dir, ["nuget", "--nuget", "checks/licences.json", "--advisory"], { BASE_SHA: base });
  ok(advised.status === 0 && /Advisory: nothing fails for it yet/.test(advised.out), "where advisory, it fails nothing", advised.out);
}
// (#1361, point 19: a restore whose dotnet is not on this machine did not run, in each of two calls, the run exiting 127
// with its mend; with a check that failed beside them, the run failed)
if (process.platform !== "win32") {
  const dir = project({ "checks/a.json": "{}\n", "checks/b.json": "{}\n", ".github/workflows/nuget.yml": ["a", "b"].map((c, k) => `${k ? "" : "name: nuget\non: pull_request\njobs:\n"}  n${k}:\n    uses: ${CORE}/.github/workflows/nuget.yml@${"a".repeat(40)}\n    with:\n      config: checks/${c}.json\n`).join("") });
  const base = git(dir, "rev-parse", "HEAD");
  fs.writeFileSync(path.join(dir, "core/scripts/nuget-look.sh"), 'echo "run=true" >> "$GITHUB_OUTPUT"\necho "built=true" >> "$GITHUB_OUTPUT"\n');
  const bin = gitAlone("no-dotnet-bin");
  const lacked = () => run(dir, [], { BASE_SHA: base, PATH: bin, ...inWorkflow() });
  const alone = lacked();
  ok(alone.status === 127 && /^dotnet could not be started \(spawnSync dotnet ENOENT\)\.$/m.test(alone.out) && /^FAIL 2 of \d+ checks could not run here, since this machine lacks dotnet: Restore each project file from its lock file alone; Restore each project file from its lock file alone\. Mend: /m.test(alone.out)
    && !/A restore from a lock file failed/.test(alone.out) && !/checks failed/.test(alone.out) && mended(alone.out), "nuget: a restore whose dotnet is not on this machine did not run, in each of two calls: it says so with its mend and exits 127, as a shell does for a command not found", alone.out);
  fs.writeFileSync(path.join(dir, "fails.txt"), "lookup.mjs");
  const beside = lacked();
  ok(beside.status === 1 && /^2 of \d+ checks failed, each saying its mend above: Each package new/m.test(beside.out) && /could not run here, since this machine lacks dotnet/.test(beside.out), "  and where a check failed beside them, the run fails", beside.out);
}
// nuget: the read before the restore runs whatever the look says it ran; each project is restored into a folder of its
// own and read at once with --restored and its lock file, the read before it not (after a restore, the script reads
// nothing of git's for the base), and that folder is gone before the next project's restore starts, whatever the
// restore or the read did. Stand-ins for dotnet and nuget.mjs, on Linux, where dotnet's is a script of the shell's:
// each restore prints the folders of packages that stand beside its own.
if (process.platform !== "win32") {
  const dir = project();
  const base = git(dir, "rev-parse", "HEAD");
  const bin = path.join(tmp, "dotnet-bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, "dotnet"), `#!/bin/sh
for a in "$@"; do case "$a" in -p:RestorePackagesPath=*) to=\${a#-p:RestorePackagesPath=};; ./*) project=$a;; esac; done
[ -n "$to" ] || exit 0
own=$(dirname "$to"); caches=own; for c in "$NUGET_HTTP_CACHE_PATH" "$NUGET_PLUGINS_CACHE_PATH" "$NUGET_SCRATCH"; do case "$c" in "$own"/*) ;; *) caches=shared;; esac; done
mkdir -p "$to/some.pkg/1.0.0"; echo "ran dotnet restore $project, folders standing: $(ls -d "$(dirname "$own")"/nuget-restore-* | wc -l), caches $caches"
case "$project" in *"$FAIL_RESTORE"*) [ -n "$FAIL_RESTORE" ] && exit 1;; esac; exit 0
`, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, "core/scripts/nuget.mjs"), `import fs from "node:fs";
const args = process.argv.slice(2);
if (process.env.MARK_SEEN) fs.appendFileSync(process.env.MARK_SEEN, \`\${process.env.CORE_PRINTER_MARK ?? "none"} \${args.join(" ")}\\n\`);
if (args.includes("--projects")) { console.log("src/A/A.csproj\\nsrc/B/B.csproj"); process.exit(0); }
if (args.includes("--sources")) { console.log("https://api.nuget.org/v3/index.json"); process.exit(0); }
console.log(\`ran nuget.mjs [\${args.join(" ")}]\`);
if (args.includes("--restored") && process.env.FAIL_READ && args.join(" ").includes(process.env.FAIL_READ)) { console.log("FAIL the read failed here. Mend: mend it."); process.exit(1); }
`);
  for (const built of ["true", "false"]) {
    fs.writeFileSync(path.join(dir, "core/scripts/nuget-look.sh"), `echo "run=true" >> "$GITHUB_OUTPUT"\necho "built=${built}" >> "$GITHUB_OUTPUT"\n`);
    const r = run(dir, ["nuget", "--nuget", "checks/licences.json"], { BASE_SHA: base, PATH: `${bin}${path.delimiter}${env.PATH}`, ...inWorkflow() });
    const after = r.out.indexOf("ran dotnet restore"), runs = [...r.out.matchAll(/^ran nuget\.mjs \[checks\/licences\.json --packages (.*)\]/gm)];
    const before = runs.filter(m => m.index < after), reads = runs.filter(m => m.index > after), restores = [...r.out.matchAll(/^ran dotnet restore (\S+), folders standing: +(\d+), caches own$/gm)];
    ok(r.status === 0 && before.length === 1 && before.every(m => / --fetched$/.test(m[1])) && restores.map(m => m[1]).join() === "./src/A/A.csproj,./src/B/B.csproj"
      && reads.length === 2 && reads.every((m, i) => m.index > restores[i].index && (!restores[i + 1] || m.index < restores[i + 1].index) && m[1].endsWith(` --restored --lock src/${"AB"[i]}/packages.lock.json`)),
      `nuget: whatever the look says it ran (built=${built}), the read before the restore runs, and each project's restore is read at once, given --restored and its lock file`, r.out);
  }
  // (each run of nuget.mjs, the core's own, that lists the projects or sources is handed the printer's mark, so the
  // printer above reads its lines as marked; with no mark given, none. Its other runs go through a printer below, which
  // gives a mark of its own)
  for (const given of [randomBytes(16).toString("hex"), ""]) {
    const seen = path.join(tmp, `mark-seen-${given ? "given" : "none"}`);
    const r = run(dir, ["nuget", "--nuget", "checks/licences.json", "--own-repository"], { BASE_SHA: base, PATH: `${bin}${path.delimiter}${env.PATH}`, CORE_PRINTER_MARK: given, MARK_SEEN: seen });
    const handed = (fs.existsSync(seen) ? fs.readFileSync(seen, "utf8").split("\n") : []).filter(l => / --(projects|sources)$/u.test(l));
    ok(r.status === 0 && handed.length === 2 && handed.every(l => l.startsWith(`${given || "none"} `)), `nuget: each run of the core's nuget.mjs that lists the projects or sources is handed the printer's mark${given ? "" : ", and none where none was given"}`, `${handed.join("\n")}\n${r.out}`);
  }
  // (no earlier project's folder stands as a later one restores: where each restore passed, where the first failed, and
  // where the first one's read failed)
  for (const [what, extra] of [["each passed", {}], ["the first restore failed", { FAIL_RESTORE: "src/A/" }], ["the first read failed", { FAIL_READ: "src/A/" }]]) {
    const r = run(dir, ["nuget", "--nuget", "checks/licences.json", "--own-repository"], { BASE_SHA: base, PATH: `${bin}${path.delimiter}${env.PATH}`, ...extra });
    const standing = [...r.out.matchAll(/^ran dotnet restore (\S+), folders standing: +(\d+), caches own$/gm)].map(m => Number(m[2]));
    ok(standing.length === 2 && standing.every(n => n === 1) && r.status === (what === "each passed" ? 0 : 1),
      `nuget: as each project restores, only its own folder of packages, with NuGet's caches and scratch folder inside it, stands (${what})`, r.out);
  }
  // (no restore runs, nor the read before it, unless the code is proven the repository's own: in a workflow, a pull
  // request whose event file names this repository as its head's; elsewhere, --own-repository. Where the look finds a
  // change, the check fails saying its mend; where it finds none, it passes; the look is told whether it may restore)
  fs.writeFileSync(path.join(dir, "core/scripts/nuget-look.sh"), 'echo "ran the look, OWN=$OWN"\necho "run=$LOOK_RUN" >> "$GITHUB_OUTPUT"\n');
  const proven = (args, extra, look = "true") => run(dir, ["nuget", "--nuget", "checks/licences.json", ...args], { BASE_SHA: base, PATH: `${bin}${path.delimiter}${env.PATH}`, LOOK_RUN: look, ...extra });
  const refused = r => r.status === 1 && /^ran the look, OWN=$/m.test(r.out) && /^FAIL this pull request comes from another repository, or nothing proves the code checked out is this repository's own, and it changes what NuGet reads; a restore runs its build files, so none ran\. Mend: the owner brings the change into a branch of the repository/m.test(r.out)
    && !/^ran (nuget\.mjs \[checks|dotnet restore)/m.test(r.out) && mended(r.out);
  for (const [what, args, extra] of [["a pull request from another repository", [], inWorkflow({ head: "stranger/project" })], ["one whose head repository is missing", [], inWorkflow({ head: null })],
    ["a pull_request_target from another repository", [], inWorkflow({ name: "pull_request_target", head: "stranger/project" })],
    ["a pull_request_target whose event names this repository as its head's", [], inWorkflow({ name: "pull_request_target" })],
    ["a workflow_run", [], inWorkflow({ name: "workflow_run" })], ["a push with no event file", [], { ...inWorkflow({ name: "push" }), GITHUB_EVENT_PATH: "" }],
    ["a pull request with no event file", [], { ...inWorkflow(), GITHUB_EVENT_PATH: path.join(tmp, "no-event.json") }],
    ["--own-repository in a workflow, for another repository's pull request", ["--own-repository"], inWorkflow({ head: "stranger/project" })], ["a run by hand without --own-repository", [], {}]]) {
    const r = proven(args, extra);
    ok(refused(r), `nuget: ${what} changing what NuGet reads fails with its mend, and no restore runs, nor the read before it`, r.out);
  }
  const quiet = proven([], inWorkflow({ head: "stranger/project" }), "false");
  ok(quiet.status === 0 && /^ran the look, OWN=$/m.test(quiet.out) && !/^ran (nuget\.mjs \[checks|dotnet restore)/m.test(quiet.out), "nuget: and one that changes nothing NuGet reads passes, nothing restored", quiet.out);
  for (const [what, args, extra] of [["a pull request of this repository's own", [], inWorkflow()], ["a run by hand with --own-repository", ["--own-repository"], {}],
    ...["push", "schedule", "workflow_dispatch", "merge_group"].map(name => [`a ${name} run`, [], inWorkflow({ name })])]) {
    const r = proven(args, extra);
    ok(r.status === 0 && /^ran the look, OWN=true$/m.test(r.out) && /^ran dotnet restore/m.test(r.out), `nuget: ${what} restores, the look told it may`, r.out);
  }
}

done("the NuGet check as checks.mjs runs it");
