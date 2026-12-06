#!/usr/bin/env node
// Tests of advisories.mjs, and of the lookup's asking of them (lookup.mjs; #650, point 1): each package name and advisory
// invented, each answer of a registry recorded here in the shape the registry gives, trimmed to what is read, and handed
// in place of the network (floor rule 8: no live call, no real package). Run: node tests/advisories-test.mjs
import { execFileSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BULK, advised, covers, fixedOf, line } from "../scripts/advisories.mjs";
import { run } from "../scripts/lookup.mjs";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { INVENTED_SUM, NOW, answers as staged, tgz } from "../scripts/lookup-stage.mjs";

let failed = 0;
const ok = (cond, what, detail = "") => { if (!cond) { failed++; console.error(`FAIL ${what}${detail ? `\n     ${String(detail).slice(0, 1500)}` : ""}`); } };

// ---- The ranges advisories name
for (const [range, version, want] of [
  ["<4.1.2", "4.1.1", true], ["<4.1.2", "4.1.2", false], [">=3.7.0 <4.1.0", "3.9.9", true], [">=3.7.0 <4.1.0", "3.6.0", false],
  ["=0.1.1", "0.1.1", true], ["=0.1.1", "0.1.2", false], ["0.1.1", "0.1.1", true], [">=0", "9.9.9", true], ["*", "1.0.0", true],
  ["1.0.0 - 2.0.0", "1.5.0", true], ["1.0.0 - 2.0.0", "2.0.1", false], ["<=1.0.0 || >=2.0.0 <2.0.5", "2.0.4", true],
  ["<=1.0.0 || >=2.0.0 <2.0.5", "1.5.0", false], ["<2", "1.9.9", true], ["<2", "2.0.0", false],
  ["<1.0.0", "1.0.0-beta.2", true], ["<1.0.0-beta.3", "1.0.0-beta.10", false],
  ["^1.2.3", "5.0.0", true], [">=1.0.0", "not-a-version", true],
]) ok(covers(range, version) === want, `the range "${range}" ${want ? "covers" : "does not cover"} ${version}, as npm reads it (a form it does not read covers it)`);
ok(fixedOf("1.1.0", ["<1.2.0", ">=1.3.0 <1.3.2"], ["1.0.0", "1.1.0", "1.2.0", "1.2.1-rc.1", "1.3.0", "1.3.2", "2.0.0"]) === "1.2.0", "the fixed version is the lowest above it that no advisory covers, never a prerelease from a release");
ok(fixedOf("1.1.0", [">=1.0.0 <1.3.0", ">=1.3.0 <1.3.2"], ["1.2.0", "1.3.1", "1.3.2"]) === "1.3.2" && fixedOf("1.1.0", [">=0"], ["1.2.0"]) === null, "one covered by any advisory is skipped, and where every later one is covered there is none");

// ---- What each registry answers
const GHSA = (c) => `https://github.com/advisories/GHSA-${c.repeat(4)}-${c.repeat(4)}-${c.repeat(4)}`;
const npmAdvisory = (id, range, severity, cwe = ["CWE-79"]) => ({ id, url: GHSA(id), title: "Invented title: do this to attack it", severity, vulnerable_versions: range, cwe });
const recorded = {
  "https://registry.npmjs.org/broken-moss": { status: 200, json: { versions: { "1.1.0": {}, "1.1.1": {}, "1.2.0": {}, "2.0.0": {} } } },
  "https://registry.npmjs.org/bad-moss": { status: 200, json: { versions: { "1.1.0": {} } } },
  "https://pypi.org/pypi/weak-moss/1.1.0/json": { status: 200, json: { info: {}, vulnerabilities: [
    { id: "PYSEC-2026-1", aliases: ["GHSA-vvvv-vvvv-vvvv"], fixed_in: ["1.1.4", "1.0.9"], details: "Invented text of an outsider", withdrawn: null },
    { id: "PYSEC-2026-2", fixed_in: ["1.2.0"], withdrawn: null },
    { id: "PYSEC-2026-3", fixed_in: [], withdrawn: "2026-01-01T00:00:00Z" }] } },
  "https://pypi.org/pypi/planted-moss/1.0.0/json": { status: 200, json: { info: {}, vulnerabilities: [{ id: "MAL-2026-7", fixed_in: [], withdrawn: null }] } },
  "https://pypi.org/pypi/plain-moss/1.0.0/json": { status: 200, json: { info: {}, vulnerabilities: [] } },
};
let bulk = { "broken-moss": [npmAdvisory("g", "<1.1.1", "moderate"), npmAdvisory("h", ">=1.1.1 <1.2.0", "high"), npmAdvisory("j", "<1.0.0", "critical")], "bad-moss": [npmAdvisory("m", ">=0", "critical", ["CWE-506"])] };
const posted = [];
const get = async (url, body) => {
  if (url === BULK) { posted.push(body); return bulk === null ? { status: 503 } : { status: 200, json: bulk }; }
  return recorded[url] ?? { status: 404 };
};
const pkg = (name, extra = {}) => ({ name, version: "1.1.0", lockPath: "package-lock.json", direct: true, by: [], ...extra });
const nugetFacts = async () => ({ versions: new Set(["1.0.0", "1.1.0", "1.2.0"]), advisories: new Map([["1.0.0", [{ advisoryUrl: GHSA("q"), severity: "2" }]], ["1.1.0", []]]) });
let r = await advised([pkg("broken-moss"), pkg("bad-moss", { direct: false, by: ["host-moss"] }), pkg("clean-moss"), pkg("weak-moss", { pypi: true, lockPath: "requirements.txt" }), pkg("planted-moss", { pypi: true, version: "1.0.0" }), pkg("plain-moss", { pypi: true, version: "1.0.0" }), pkg("Invented.Moss.Weak", { nuget: true, version: "1.0.0" })], { get, facts: nugetFacts });
const of = (name) => r.findings.find((f) => f.name === name);
ok(posted.length === 1 && JSON.stringify(posted[0]) === JSON.stringify({ "broken-moss": ["1.1.0"], "bad-moss": ["1.1.0"], "clean-moss": ["1.1.0"] }), "npm's packages are asked in one bulk call, each name with its version, as npm's audit asks", JSON.stringify(posted));
ok(of("broken-moss")?.advisories.length === 1 && of("broken-moss").fixed === "1.2.0" && !of("broken-moss").high && !of("broken-moss").malicious, "of npm's advisories, only those whose range covers the version count, and the fix is the lowest later version none covers", JSON.stringify(of("broken-moss")));
ok(of("bad-moss")?.malicious && of("bad-moss").fixed === null && of("bad-moss").high, "one marked as embedded malicious code is malicious, with no version free of it", JSON.stringify(of("bad-moss")));
ok(!of("clean-moss") && !of("plain-moss") && r.unread.length === 0, "a package no advisory covers is no finding", JSON.stringify(r));
ok(of("weak-moss")?.advisories.length === 2 && of("weak-moss").fixed === "1.2.0" && of("weak-moss").high && of("weak-moss").advisories[0].url === GHSA("v"), "PyPI's advisories of the version, a withdrawn one left out: the fix is the highest of each one's lowest fixed version above it, and a severity PyPI does not give counts as High", JSON.stringify(of("weak-moss")));
ok(of("planted-moss")?.malicious && of("planted-moss").fixed === null, "a PyPI advisory of the malicious packages' database marks it malicious", JSON.stringify(of("planted-moss")));
ok(of("Invented.Moss.Weak")?.fixed === "1.1.0" && of("Invented.Moss.Weak").high, "NuGet's advisories of the version, as its registration page lists them, and the lowest later version it lists none for", JSON.stringify(of("Invented.Moss.Weak")));
const text = r.findings.map(line).join("\n");
ok(!/Invented title|Invented text/u.test(text) && r.findings.every((f) => mended(`FAIL: ${line(f)}`)), "a finding's line names each advisory by its link alone, never its text, and says its mend", text);
ok(/broken-moss@1\.1\.0: 1 known vulnerability .*at worst moderate\. Mend: take broken-moss@1\.2\.0, the lowest version above it/u.test(text), "a vulnerable version's mend is its fixed version, taken as any update", text);
ok(/bad-moss@1\.1\.0: .*listed as malicious\. Mend: take it out at once, .*another package/u.test(text), "a malicious one's mend is to take it out at once, for another package", text);
bulk = null;
r = await advised([pkg("broken-moss")], { get, facts: nugetFacts });
ok(r.findings.length === 0 && /broken-moss@1\.1\.0: npm's registry's audit could not be read \(it answered 503\)/u.test(r.unread.join("\n")), "an audit that does not answer is said unread, never passed", JSON.stringify(r));

// ---- The lookup asks it of each version a pull request brings
const tmp = scratchDir("advisories-lookup-");
const git = (...args) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: tmp, encoding: "utf8" }).trim();
try {
  git("init", "-q");
  writeFileSync(join(tmp, "licences.json"), JSON.stringify({ lockfiles: ["package-lock.json"], ships: [] }));
  writeFileSync(join(tmp, "package.json"), "{}");
  const write = (packages) => writeFileSync(join(tmp, "package-lock.json"), JSON.stringify({ lockfileVersion: 3, packages: { "": { dependencies: Object.fromEntries(Object.keys(packages).map((k) => [k.slice(13), "*"])) }, ...Object.fromEntries(Object.entries(packages).map(([k, v]) => [k, { version: v, resolved: tgz(k.slice(13), v), integrity: INVENTED_SUM }])) } }));
  write({ "node_modules/tidy-moss-format": "1.1.0" });
  git("add", "-A"); git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD"), config = join(tmp, "licences.json");
  bulk = { "tidy-moss-format": [npmAdvisory("c", "<1.2.0", "high")], "tidy-moss-helper": [npmAdvisory("f", ">=0", "critical", ["CWE-506"])] };
  recorded["https://registry.npmjs.org/tidy-moss-format"] = { status: 200, json: { ...staged["https://registry.npmjs.org/tidy-moss-format"].json, versions: { "1.1.0": {}, "1.2.0": {} } } };
  const stagedGet = async (url, body) => (url === BULK || recorded[url] ? get(url, body) : staged[url] ?? { status: 404 });
  let out = await run(config, { root: tmp, base, get: stagedGet, now: NOW });
  ok(out.code === 0 && out.lines.includes("ok   0 versions the pull request brings asked of their registry's advisories: none known to be vulnerable"), "a version that stood before is not asked, so nothing that stood is failed (\"Nothing locks a project\")", out.lines.join("\n"));
  write({ "node_modules/tidy-moss-format": "1.1.0", "node_modules/tidy-moss-helper": "1.1.0" });
  out = await run(config, { root: tmp, base, get: stagedGet, now: NOW });
  let all = out.lines.join("\n");
  ok(out.code === 1 && /^FAIL: package-lock\.json: tidy-moss-helper@1\.1\.0: 1 known vulnerability .*listed as malicious\. Mend: take it out at once/mu.test(all) && !/^FAIL: .*tidy-moss-format/mu.test(all) && mended(all) && all.includes("1 of 1 version the pull request brings have a known vulnerability"), "a new package at a version listed as malicious fails, saying its mend, and the one that stood is not asked", all);
  bulk = { "tidy-moss-format": [npmAdvisory("c", "<1.2.0", "high")] };
  write({ "node_modules/tidy-moss-format": "1.1.1" });
  out = await run(config, { root: tmp, base, get: stagedGet, now: NOW });
  all = out.lines.join("\n");
  ok(out.code === 1 && /^FAIL: package-lock\.json: tidy-moss-format@1\.1\.1: 1 known vulnerability in npm's registry's database \(https:\/\/github\.com\/advisories\/GHSA-cccc-cccc-cccc\), at worst high\. Mend: take tidy-moss-format@1\.2\.0/mu.test(all), "an update to a version with a known vulnerability fails, saying the fixed version", all);
} finally { rmSync(tmp, { recursive: true, force: true }); }

if (failed) { console.error(`${failed} failing`); process.exit(1); }
console.log("ok   advisories.mjs, and the lookup's asking of them");
