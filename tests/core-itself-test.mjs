// Tests of the scripts that read the core's own repository as the core, whatever core-manifest.md stands at its root
// (#1475; core-path.mjs's coreItself, copyAside and rulesFile, as #1350, #1441 and #1467 took them): each is run on a
// scratch repository that tracks scripts/core-path.mjs at its root, as the core's own does, beside a manifest naming a
// folder or rows, and, where a project's reading differs, on one without that script. Git and Node's own modules.
//
//   node tests/core-itself-test.mjs
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { underCopy, rulesFile } from "../scripts/core-path.mjs";
import { copied, checkout, tmp, OWN_SCRIPT } from "../scripts/core-path-scratch.mjs";
import { root, tally } from "../scripts/scratch-core.mjs";
import { heldPackages } from "../scripts/held.mjs";
import { run as lookupRun } from "../scripts/lookup.mjs";
import { ownHolders } from "../scripts/holders-own.mjs";
import { main as mergeLine } from "../scripts/merge-line.mjs";
import { main as runnersMain } from "../scripts/runners.mjs";

const { ok, done } = tally();
const NOW = Date.parse("2026-11-17T12:00:00Z");
// (each made once, by its name)
const made = new Map();
const once = (name, make) => { if (!made.has(name)) made.set(name, make()); return made.get(name); };
const core = (name, files) => once(`${name}-own`, () => checkout(tmp, `${name}-own`, { ...OWN_SCRIPT, ...files }, { commit: true }));
const project = (name, files) => once(`${name}-copy`, () => checkout(tmp, `${name}-copy`, files, { commit: true }));
const inside = (dir, f) => { const here = process.cwd(); process.chdir(dir); try { return f(); } finally { process.chdir(here); } };
const node = (dir, script, ...args) => { const r = spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 28 }); return `${r.stdout}${r.stderr}`; };

// the one test of a path under the copy
ok(underCopy("lib/a", "lib/") && !underCopy("src/a", "lib/") && !underCopy("lib/a", null) && !underCopy("lib/a", ""), "a path is under the copy only where a copy is set aside");

// the rows and slots are read from AGENTS.md in the core's own repository, from the manifest in a project
const rows = { "core-manifest.md": `${copied("lib/")}\n| *shape check* | \`checks/other.json\` |\n| *users get* | \`merges\` |\n`,
  "AGENTS.md": "the *shape check*: `scripts/shape.mjs` with `.github/shape.json`\nthe *users get*: `releases`\n" };
{
  const own = core("rows", rows), copy = project("rows", rows);
  ok(rulesFile(own) === "AGENTS.md" && rulesFile(copy) === "core-manifest.md" && rulesFile(checkout(tmp, "rows-none", { "a.md": "x\n" })) === undefined, "the file the rows are read from: AGENTS.md in the core's own repository, the manifest in a project, none where neither stands");
  // test-record.mjs, as the manifest or AGENTS.md names the shape check's config
  const record = dir => node(dir, "test-record.mjs");
  ok(/\.github\/shape\.json/u.test(record(own)) && !/checks\/other\.json/u.test(record(own)) && /checks\/other\.json/u.test(record(copy)), "test-record.mjs reads the shape check's config from AGENTS.md in the core's own repository, whatever manifest stands at its root, and from the manifest in a project", record(own) + record(copy));
  // merge-line.mjs and runners.mjs, as the manifest or AGENTS.md says what users get
  const host = route => { if (route === "repos/o/n") return JSON.stringify({ default_branch: "main", private: false, owner: { type: "User", login: "o" } }); throw new Error("not read here"); };
  const said = main => dir => inside(dir, () => { const out = []; main(["--repo", "o/n"], { gh: host, say: l => out.push(l), warn: l => out.push(l) }); return out.join("\n"); });
  for (const [name, main] of [["merge-line.mjs", mergeLine], ["runners.mjs", runnersMain]]) {
    const own2 = core(`rows-${name}`, { ...rows, "scripts/merge-line.mjs": "export {};\n" }), run = said(main);
    ok(/its users get: a release, as the manifest's row \*users get\* says/u.test(run(own2)) && /its users get: each merge, as the manifest's row \*users get\* says/u.test(run(project(`rows-${name}`, rows))),
      `${name} reads the core's own repository's rows from AGENTS.md, whatever manifest stands at its root, and a project's from its manifest`, run(own2));
  }
}

// test-record.mjs counts a test as guarding a stated rule by the rule files, the manifest at the core's own root not among them
{
  const files = { "core-manifest.md": `${copied("lib/")}\n| *shape check* | \`.github/shape.json\` |\nThe rule that tests/a-test.mjs guards.\n`, "AGENTS.md": "the *shape check*: `scripts/shape.mjs` with `.github/shape.json`\n",
    ".github/shape.json": JSON.stringify({ baseline: ".github/shape-baseline.json", code: ["src", "tests"], tests: ["tests/"] }), "src/a.mjs": "export const a = 1;\n", "tests/a-test.mjs": "import '../src/a.mjs';\n" };
  const guards = dir => /it guards a stated rule/u.test(node(dir, "test-record.mjs"));
  ok(!guards(core("guarding", files)) && guards(project("guarding", files)), "test-record.mjs does not read a manifest at the core's own root among the rule files a test is said to guard, and reads a project's");
}

// the rules a project's own rule files hold leave its copy aside, and the core's own repository has none
{
  const files = { "core-manifest.md": copied("tasks/"), "AGENTS.md": "# P\n\n@tasks/x.md\n", "tasks/x.md": "# X\n\n- **A rule of its own.** It holds.\n" };
  const keys = dir => ownHolders(dir).rules.map(r => r.file);
  ok(keys(core("holders", files)).includes("tasks/x.md") && !keys(project("holders", files)).includes("tasks/x.md"), "holders-own.mjs reads a rule file in the folder a manifest at the core's own root names, and leaves a project's copy aside");
}

// the size check's reports count a file in the folder a manifest at the core's own root names, as one of the repository's own
{
  const dir = path.join(tmp, "sizes-own");
  fs.cpSync(path.join(root, "scripts"), path.join(dir, "scripts"), { recursive: true });
  checkout(tmp, "sizes-own", { "core-manifest.md": copied("lib/"), "lib/big.md": "word ".repeat(600), "checks/sizes.json": JSON.stringify({ each: 1024, read: {}, total: 1024, split: 2000, reports: ["lib/"] }) });
  const run = spawnSync(process.execPath, [path.join(dir, "scripts/reading-size.mjs"), "checks/sizes.json"], { cwd: dir, encoding: "utf8" }), r = `${run.stdout}${run.stderr}`;
  ok(/lib\/big\.md/u.test(r), "reading-size.mjs counts a report in the folder a manifest at the core's own root names as one of the repository's own", r);
}

// the code measure counts a file in that folder, as the core's own, where it is given the repository
{
  const files = { "core-manifest.md": copied("lib/"), "lib/a.mjs": "export const a = 1;\n", "src/b.mjs": "export const b = 2;\n" };
  let said = "";
  const counted = dir => { const json = path.join(tmp, `shape-${path.basename(dir)}.json`); said += node(dir, "code-shape.mjs", "--repo", dir, "--json", json); return fs.existsSync(json) ? JSON.parse(fs.readFileSync(json, "utf8")).files.code : null; };
  const own = counted(core("shape", files)), copy = counted(project("shape", files));
  ok(own === 3 && copy === 1, "code-shape.mjs counts the files in the folder a manifest at the core's own root names (the script, lib/a.mjs and src/b.mjs), and leaves a project's copy aside (src/b.mjs alone)", JSON.stringify([own, copy]) + said);
}

// a source folder in that folder is the core's own, for the held packages and for the lookup of new ones
{
  const lock = packages => JSON.stringify({ version: 1, dependencies: { net8: packages } });
  const moss = { "Invented.Moss.Old": { type: "Direct", requested: "[1.0.0, )", resolved: "1.0.0", contentHash: "abc=" } };
  const files = { "core-manifest.md": copied("lib/"), "package.json": "{}", "package-lock.json": JSON.stringify({ lockfileVersion: 3, packages: { "": {} } }), "lib/feed/.keep": "",
    "licences.json": JSON.stringify({ lockfiles: ["package-lock.json"], ships: [], nuget: { ships: ["src/packages.lock.json"], tools: [], sources: ["lib/feed/"] } }) };
  const sources = dir => inside(dir, () => heldPackages(dir, [["licences.json", true]]).packages.map(p => p.sources).join());
  const held = { ...files, "src/packages.lock.json": lock(moss) }, own = sources(core("held", held)), copy = sources(project("held", held));
  ok(own === "1" && copy !== "1", "held.mjs takes a source folder in the folder a manifest at the core's own root names as the core's own, where a project's copy may name none (the config then reads as none)", JSON.stringify([own, copy]));
  // (a package the lock file newly holds, the registry answering that it knows none: a failure, unless a source of its own is named)
  const found = async dir => {
    const git = (...args) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" }).stdout.trim();
    const base = git("rev-parse", "HEAD");
    fs.writeFileSync(path.join(dir, "src/packages.lock.json"), lock(moss));
    git("add", "-A"); git("commit", "-qm", "head");
    return (await lookupRun(path.join(dir, "licences.json"), { root: dir, base, nuget: true, get: async () => ({ status: 404 }), now: NOW })).lines.join("\n");
  };
  const empty = { ...files, "src/packages.lock.json": lock({}) }, said = await found(core("lookup", empty)), kept = await found(project("lookup", empty));
  ok(!/nuget\.sources/u.test(said) && /nuget\.sources/u.test(kept), "lookup.mjs takes it so too", said + kept);
}

done("the core's own repository read as the core");
