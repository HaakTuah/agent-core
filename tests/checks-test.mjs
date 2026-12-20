// Tests of scripts/checks.mjs, the one script that holds the steps of the core's pull-request checks without a secret
// (#376), on a scratch project whose copy of the core holds checks.mjs as it stands here and a stand-in for each check
// it runs (scripts/checks-scratch.mjs): each check runs even after one before it failed, with its base and its file; its
// failures and its own say their mend; with no part named, it runs what the project's calls to the core's workflows run,
// folded into core.yml or each in its own; and a check is read as not run only where a program it started was lacking.
// The package checks' own cases: checks-signatures-test.mjs and checks-nuget-test.mjs. What each check does is its own
// test's. Git, bash and Node's own modules.
//
//   node tests/checks-test.mjs
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { COPIES, notRun, unrunMend } from "../scripts/checks.mjs";
import { CALLS, checksScratch } from "../scripts/checks-scratch.mjs";
import { mended } from "../scripts/mend.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { tmp, git, project, run } = checksScratch("checks-test-");

// the part copies: each check in turn, a failure not stopping the rest, each given its base and its file
{
  const dir = project({ "fails.txt": "pointers.mjs" });
  const head = git(dir, "rev-parse", "HEAD");
  const r = run(dir, ["copies", "--copies", "checks/copies.json", "--sizes", "checks/sizes.json", "--base", head]);
  const ran = [...r.out.matchAll(/^ran (\S+)/gm)].map(m => m[1]);
  ok(r.status === 1 && ran.join() === COPIES.map(([, s]) => s).join() && /^ran copies\.mjs \[checks\/copies\.json\] COPIES_BASE=[0-9a-f]{40}/m.test(r.out) && /^ran reading-size\.mjs \[checks\/sizes\.json\] SIZES_BASE=/m.test(r.out)
    && /^ran shape\.mjs \[\] SHAPE_BASE=[0-9a-f]{40}/m.test(r.out) && /^ran choices\.mjs \[\] CHOICES_BASE=[0-9a-f]{40}/m.test(r.out) && /^ran types\.mjs \[\] TYPES_BASE=[0-9a-f]{40}/m.test(r.out) && /1 of 11 checks failed/.test(r.out) && mended(r.out),
  "copies: each of its ten checks runs, in order, the one that fails not stopping the rest, each with its base and its file; it fails, and says each failure's mend", r.out);
  const none = run(dir, ["copies", "--copies", "c.json", "--sizes", "s.json", "--base", ""]);
  ok(/^ran copies\.mjs \[c\.json\] COPIES_BASE=(,|$)/m.test(none.out), "with the base given empty, as on a push to main, each check is given none", none.out);
}
// #1480: the combined local command keeps description inputs with that part.
{
  const copies = "    with:\n      copies: copies.json\n      sizes: sizes.json\n";
  const dir = project({ ".github/workflows/core.yml": CALLS(copies + "      description: true\n"), "body.md": "body" });
  const sign = ["local", "example"].join("-");
  const base = git(dir, "rev-parse", "HEAD");
  const combined = () => run(dir, ["copies", "description", "--from-calls", "--description", "body.md"],
    { GH_TOKEN: sign, PR_HARDENING: "true", PR_CREATED: "2026-12-01T00:00:00Z", GITHUB_REPOSITORY: "example-owner/example-repo",
      BASE_SHA: base, GITHUB_REF: "refs/pull/11/merge", EXTRA_INPUT: "unused", NODE_V8_COVERAGE: path.join(tmp, "coverage") });
  const runtimeOnly = `const e = process.env;
if (["GH_TOKEN", "PR_HARDENING", "PR_CREATED", "BASE_SHA", "GITHUB_REPOSITORY", "GITHUB_REF", "NODE_V8_COVERAGE", "EXTRA_INPUT"].some(k => k in e) ||
    !e.PATH || !e.GIT_CONFIG_PARAMETERS?.includes("core.hooksPath=/dev/null")) process.exit(1);`;
  for (const [, script] of COPIES) fs.writeFileSync(path.join(dir, "core/scripts", script),
    runtimeOnly);
  fs.writeFileSync(path.join(dir, "core/scripts/pr-description.mjs"), `const e = process.env;
if ("NODE_V8_COVERAGE" in e || e.EXTRA_INPUT || e.GITHUB_REF !== "refs/pull/11/merge" || e.BASE_SHA !== "${base}" ||
    e.GH_TOKEN !== ${JSON.stringify(sign)} || e.PR_HARDENING !== "true" || e.PR_BODY !== "body" ||
    e.PR_CREATED !== "2026-12-01T00:00:00Z" || e.GITHUB_REPOSITORY !== "example-owner/example-repo") process.exit(1);
console.log("checked description");`);
  const result = combined();
  ok(result.status === 0 && result.out.includes("checked description") && result.out.includes(`${COPIES.length + 1} checks passed`),
    "the combined local run gives the description its inputs without sharing them with the copies checks");
  // A fresh worktree needs the copy's packages before it can read the project's calls.
  const folder = path.join(dir, "core/.packages");
  const prepare = () => {
    if (fs.existsSync(path.join(folder, "node_modules"))) fs.renameSync(path.join(folder, "node_modules"), path.join(folder, "ready"));
    return combined();
  };
  fs.writeFileSync(path.join(dir, "core/scripts/install.mjs"), `import fs from "node:fs";
${runtimeOnly}
if ("CORE_PRINTER_MARK" in e) process.exit(1);
fs.renameSync(".packages/ready", ".packages/node_modules");`);
  const fresh = prepare();
  ok(fresh.status === 0 && fresh.out.includes("installed them first") && fresh.out.includes("checked description") &&
    fresh.out.includes(`${COPIES.length + 1} checks passed`), "a fresh copy prepares its packages with runtime inputs alone and still checks the description");
  fs.writeFileSync(path.join(dir, ".github/workflows/core.yml"), CALLS(copies));
  const only = prepare();
  ok(only.status === 0 && only.out.includes("installed them first") && !only.out.includes("checked description") &&
    only.out.includes(`${COPIES.length} checks passed`), "the same separation holds for a fresh project that calls only copies");
}
// its own failures say their mend
{
  const dir = project();
  for (const [what, args] of [["a part or option it does not know", ["--fast"]], ["an option with no value", ["copies", "--copies"]], ["copies without its marks", ["copies", "--copies", "c.json"]],
    ["a description with nothing to read", ["description"]], ["a base that is no commit", ["copies", "--copies", "c", "--sizes", "s", "--base", "nowhere"]],
    ["no part, and no call to the core's workflows", []]]) {
    const r = run(dir, args);
    ok(r.status === 1 && mended(r.out), `${what}: it fails, saying its mend`, r.out);
  }
}
// a base that cannot be had fails as a check of its own, and every check of the part still runs
{
  const dir = project();
  const r = run(dir, ["copies", "--copies", "c.json", "--sizes", "s.json", "--base", "origin/nowhere"]);
  ok(r.status === 1 && [...r.out.matchAll(/^ran (\S+)/gm)].length === COPIES.length && /^FAIL --base origin\/nowhere is no commit here/m.test(r.out) && mended(r.out),
    "a base that cannot be fetched fails as a check of its own, saying its mend, and each of the seven checks still runs", r.out);
}
// (#674) in a checkout as the workflows make one, the merge commit and its parents with no branch of origin's, whose
// origin refuses a fetch with no token as a private repository's does: origin/main cannot be had, and HEAD^1, which the
// workflows give, is had with no fetch and given to each check as its commit
{
  const origin = project();
  git(origin, "switch", "-q", "-c", "change");
  fs.writeFileSync(path.join(origin, "a.txt"), "a\n");
  git(origin, "add", "-A");
  git(origin, "commit", "-q", "-m", "change");
  git(origin, "switch", "-q", "main");
  git(origin, "merge", "-q", "--no-ff", "--no-edit", "change");
  const base = git(origin, "rev-parse", "HEAD^1");
  const ws = path.join(tmp, "checkout");
  git(tmp, "init", "-q", ws);
  git(ws, "remote", "add", "origin", path.join(tmp, "refuses.git")); // (no repository there: every fetch fails)
  git(ws, "fetch", "-q", "--depth=2", "--no-tags", `file://${origin}`, git(origin, "rev-parse", "HEAD"));
  git(ws, "checkout", "-q", "--detach", "FETCH_HEAD");
  const refused = run(ws, ["copies", "--copies", "c.json", "--sizes", "s.json", "--base", "origin/main"]);
  ok(refused.status === 1 && /^FAIL --base origin\/main is no commit here, and could not be fetched/m.test(refused.out) && mended(refused.out),
    "where origin refuses a fetch, the base given as origin/<branch> cannot be had, which the workflows gave before #674", refused.out);
  const r = run(ws, ["copies", "--copies", "c.json", "--sizes", "s.json", "--base", "HEAD^1"]);
  const given = [...r.out.matchAll(/^ran \S+ \[[^\]]*\] (\w+_BASE)=([^,\s]*)/gm)];
  ok(r.status === 0 && given.length === COPIES.filter(([, , , v]) => v).length && given.every(m => m[2] === base),
    "the base given as HEAD^1, the merge's first parent, is had with no fetch, and each check is given it as its commit", r.out);
}
// with no part named: what the project's calls run, folded into core.yml, or each in its own
{
  const folded = project({ ".github/workflows/core.yml": CALLS("    with:\n      copies: checks/copies.json\n      sizes: checks/sizes.json\n      description: true\n      nuget: checks/licences.json\n") });
  const r = run(folded, []);
  ok(r.status === 0 && /^ran copies\.mjs \[checks\/copies\.json\]/m.test(r.out) && /^ran nuget-look\.sh BASE= CONFIG=checks\/licences\.json$/m.test(r.out) && !/^ran pr-description/m.test(r.out) && /description check is not run/.test(r.out),
    "core.yml's inputs: the copies checks with its files, and the NuGet check's look with its config; the description only where one is given", r.out);
  // (with the core's packages not installed, the calls cannot be read, which is said so, never as calling none)
  fs.renameSync(path.join(folded, "core/.packages/node_modules"), path.join(folded, "core/.packages/away"));
  const bare = run(folded, []);
  ok(bare.status === 1 && mended(bare.out) && /cannot be read: the core's packages are not installed/.test(bare.out) && /install\.mjs/.test(bare.out) && !/^ran /m.test(bare.out),
    "with the core's packages not installed, a run with no part named fails, saying the calls cannot be read and how to install", bare.out);
  fs.renameSync(path.join(folded, "core/.packages/away"), path.join(folded, "core/.packages/node_modules"));
  fs.writeFileSync(path.join(folded, "body.md"), "the description\n");
  const d = run(folded, ["--description", "body.md"]);
  ok(d.status === 0 && /^ran pr-description\.mjs \[\] .*PR_BODY=the description/m.test(d.out), "given a description's file, it runs the description check on it", d.out);
  // the time the host gives the check is whole seconds and the Z: one given with milliseconds is read as the same moment, in that form (#1887)
  const stamped = time => run(folded, ["--description", "body.md"], { PR_CREATED: time }).out.match(/^ran pr-description.*PR_CREATED=([^,\s]*)/mu)?.[1];
  ok(stamped("2026-11-30T23:19:12.200Z") === "2026-11-30T23:19:12Z" && stamped("2026-11-30T23:19:12Z") === "2026-11-30T23:19:12Z" && stamped("2026-11-30T23:19:12.999Z") === "2026-11-30T23:19:12Z",
    "a PR_CREATED that holds milliseconds is given to the description check as the host's form of the same moment, as one without them is", stamped("2026-11-30T23:19:12.200Z"));
  ok(["notatime", "2001", "12", "2026-11-30T23:19:12", "Nov302026", "2026-13-45T99:99:99.123Z", "2026-02-30T10:00:00.5Z"].every(t => stamped(t) === t), "  and any other form, a time with no zone and a year alone among them, is passed unchanged, for the check to say it is out of form", stamped("2001"));
  const separate = project({ ".github/workflows/copies.yml": `name: copies\non: pull_request\njobs:\n  copies:\n    uses: ${CORE}/.github/workflows/copies.yml@${"a".repeat(40)}\n    with:\n      config: own/copies.json\n      sizes: own/sizes.json\n`,
    ".github/workflows/signatures.yml": `name: signatures\non: pull_request\njobs:\n  signatures:\n    uses: ${CORE}/.github/workflows/signatures.yml@${"a".repeat(40)}\n    with:\n      directory: web\n` });
  const s = run(separate, []);
  const named = run(separate, ["copies", "description", "--from-calls"]);
  ok(named.status === 0 && /^ran copies\.mjs \[own\/copies\.json\]/m.test(named.out) && !/this check reads/.test(named.out),
    "given --from-calls, only the parts named run, each with its call's inputs: copies with its config, never the signature check", named.out);
  const none = run(separate, ["nuget", "--from-calls"]);
  ok(none.status === 0 && /^note the part nuget is not run: none of the project's calls/m.test(none.out) && !/^ran /m.test(none.out),
    "and a part named that no call runs is said not to run, never passed in silence", none.out);
  ok(/^ran copies\.mjs \[own\/copies\.json\]/m.test(s.out) && /^ran reading-size\.mjs \[own\/sizes\.json\]/m.test(s.out) && /^== Does the pull request change what this check reads\?$/m.test(s.out), "the calls of their own: copies with its config and marks, and the signature check", s.out);
  // (two calls of the signature check, each for a lock file's folder of its own: each runs, nothing merged into one)
  const two = project({ "web/package.json": "{}\n", "api/package.json": "{}\n", ".github/workflows/signatures.yml": ["web", "api"].map((d, k) => `${k ? "" : "name: signatures\non: pull_request\njobs:\n"}  s${k}:\n    uses: ${CORE}/.github/workflows/signatures.yml@${"a".repeat(40)}\n    with:\n      directory: ${d}\n`).join("") });
  const both = run(two, [], { BASE_SHA: git(two, "rev-parse", "HEAD") });
  ok(both.status === 0 && (both.out.match(/^== Does the pull request change what this check reads\?$/gm) ?? []).length === 2, "two calls of the signature check, for two folders, each run by hand, as their workflows run them", both.out);
  // (two calls of the NuGet check, each with a config of its own: both lookups run before either look, which may restore)
  const nugets = project({ ".github/workflows/nuget.yml": ["checks/a.json", "checks/b.json"].map((c, k) => `${k ? "" : "name: nuget\non: pull_request\njobs:\n"}  n${k}:\n    uses: ${CORE}/.github/workflows/nuget.yml@${"a".repeat(40)}\n    with:\n      config: ${c}\n`).join("") });
  const order = run(nugets, [], { BASE_SHA: git(nugets, "rev-parse", "HEAD") });
  const at = what => order.out.indexOf(what);
  ok(at("ran lookup.mjs [checks/a.json") >= 0 && at("ran lookup.mjs [checks/b.json") >= 0 && at("ran lookup.mjs [checks/b.json") < at("ran nuget-look.sh"),
    "two calls of the NuGet check: every config's lookup runs before any look, which may run the change's build files", order.out);
}
// (#1361, point 19, #1412: a check is read as not run only where it did not pass, a program it started was not found and
// none it started failed: its four cases)
{
  const was = { lacked: 1, broke: 1 };
  ok(!notRun(true, was, { lacked: 2, broke: 1 }) && !notRun(false, was, { lacked: 1, broke: 2 }) && notRun(false, was, { lacked: 2, broke: 1 }) && !notRun(false, was, { lacked: 2, broke: 2 }), "a check is not run only where it failed with a program lacking and none it started failed: not where it passed, nor where one failed without any lacking, nor where one lacked and one failed");
}
// (#1435, point 2: the mend for what is lacking: on the host's own runners a missing SDK band is the pull request's own
// global.json, and whatever else is lacking is still asked installed; elsewhere, and where the band is not lacking, all is)
{
  const band = "the .NET SDK band the global.json names", hosted = { RUNNER_ENVIRONMENT: "github-hosted" };
  ok(/^this job already runs on the host's runners, .* own global\.json, .*run this again\.$/.test(unrunMend(band, hosted)) && !unrunMend(band, hosted).includes("Also install")
    && /global\.json.* Also install dotnet on this machine/.test(unrunMend(`dotnet, ${band}`, hosted)) && !/Also install [^.]*band/.test(unrunMend(`dotnet, ${band}`, hosted))
    && unrunMend("dotnet", hosted) === "install dotnet on this machine, or run the job where it is (the host's runners), and run this again."
    && unrunMend(band, { RUNNER_ENVIRONMENT: "self-hosted" }) === `install ${band} on this machine, or run the job where it is (the host's runners), and run this again.` && unrunMend(band, {}).startsWith("install "),
  "the mend names the pull request's own global.json only on the host's runners and for the band, and keeps asking what else is lacking installed");
}

done("the one script of the core's checks");
