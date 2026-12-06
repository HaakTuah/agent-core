#!/usr/bin/env node
// Tests of audit.mjs, the registry's own audit of every lock file once a week (#650, points 2, 4 and 6), and of what
// reads it: the look's weekly finding (look-host.mjs, look-checks.mjs), the release's hold (audit.mjs, for release.mjs), the state
// report's candidates to replace (held.mjs, state-report.mjs; point 5) and the step that has the host's dependency
// alerts on (step-checks-host.mjs; point 6). Each package name and advisory invented, each answer of a registry recorded
// here and handed in place of the network (floor rule 8: no live call, no real package). Run: node tests/audit-test.mjs
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BULK } from "../scripts/advisories.mjs";
import { JUDGED, auditAt, auditHere, bodies, heldBack, judgedOf, vulnerableHold } from "../scripts/audit.mjs";
import { UNMAINTAINED, lookAgain } from "../scripts/held.mjs";
import { TITLES } from "../scripts/look-kinds.mjs";
import { auditFinding } from "../scripts/look-checks.mjs";
import { AUDITED, AUDIT_HOURS, auditOf } from "../scripts/look-host.mjs";
import { recordBody } from "../scripts/look-keep.mjs";
import { body } from "../scripts/state-report.mjs";
import { alertsOwner, dependencyAlerts } from "../scripts/step-checks-host.mjs";
import { Unread } from "../scripts/workflow-calls.mjs";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { INVENTED_SUM, tgz } from "../scripts/lookup-stage.mjs";

let failed = 0;
const ok = (cond, what, detail = "") => { if (!cond) { failed++; console.error(`FAIL ${what}${detail ? `\n     ${String(detail).slice(0, 1500)}` : ""}`); } };
const GHSA = (c) => `https://github.com/advisories/GHSA-${c.repeat(4)}-${c.repeat(4)}-${c.repeat(4)}`;
const advisory = (c, range, severity) => ({ url: GHSA(c), severity, vulnerable_versions: range, cwe: [] });

// ---- A package the project holds whose version gains a finding, asked of its lock file
const tmp = scratchDir("audit-test-");
try {
  mkdirSync(join(tmp, ".github"), { recursive: true });
  writeFileSync(join(tmp, "licences.json"), JSON.stringify({ lockfiles: ["package-lock.json"], ships: [] }));
  const entry = (name, v) => [`node_modules/${name}`, { version: v, resolved: tgz(name, v), integrity: INVENTED_SUM }];
  writeFileSync(join(tmp, "package-lock.json"), JSON.stringify({ lockfileVersion: 3, packages: { "": { dependencies: { "mended-moss": "*", "stuck-moss": "*", "mild-moss": "*", "calm-moss": "*" } },
    ...Object.fromEntries([entry("mended-moss", "1.0.0"), entry("stuck-moss", "2.0.0"), entry("mild-moss", "3.0.0"), entry("calm-moss", "1.0.0")]),
    "node_modules/own-moss": { version: "1.0.0", resolved: "git+ssh://git@example.invalid/own-moss.git" } } }));
  const answers = {
    [BULK]: { status: 200, json: { "mended-moss": [advisory("c", "<1.0.1", "high")], "stuck-moss": [advisory("f", ">=0", "critical")], "mild-moss": [advisory("g", ">=0", "low")] } },
    "https://registry.npmjs.org/mended-moss": { status: 200, json: { versions: { "1.0.0": {}, "1.0.1": {} } } },
    "https://registry.npmjs.org/stuck-moss": { status: 200, json: { versions: { "2.0.0": {}, "2.1.0": {} } } },
    "https://registry.npmjs.org/mild-moss": { status: 200, json: { versions: { "3.0.0": {} } } },
  };
  const asked = [];
  const get = async (url, body) => { if (body) asked.push(...Object.keys(body)); return answers[url] ?? { status: 404 }; };
  let found = await auditHere(tmp, { get, configs: [["licences.json", false]] });
  ok(found.asked === 4 && found.findings.map((f) => `${f.name}:${f.fixed}`).join(",") === "mended-moss:1.0.1,mild-moss:null,stuck-moss:null" && found.unread.length === 0 && !asked.includes("own-moss"), "every package of each lock file the config names is asked at its version, and each one an advisory covers is a finding; one from anywhere but its registry is not named to it", JSON.stringify(found));
  let { task, owner } = bodies(found, found.judged, true);
  ok(/^- .*mended-moss@1\.0\.0: .*Mend: take mended-moss@1\.0\.1/mu.test(task ?? "") && !/stuck-moss|mild-moss/u.test(task ?? ""), "one with a fixed version is a task a session takes", task);
  ok(/^- \*\*High\*\* .*stuck-moss@2\.0\.0/mu.test(owner ?? "") && /^- .*mild-moss@3\.0\.0/mu.test(owner ?? "") && !/\*\*High\*\* .*mild-moss/u.test(owner ?? "") && /holds the core's release/u.test(owner ?? "") && !/mended-moss/u.test(owner ?? ""), "one with none is listed for the owner, a High one marked as holding the core's release", owner);
  ok(!/holds the core's release/u.test(bodies(found, found.judged, false).owner ?? "x") && /Nothing fails a pull request/u.test(bodies(found, found.judged, false).owner ?? ""), "in a project, the owner's list holds nothing of a release, and fails nothing");
  ok(bodies({ findings: [], unread: [] }).task === null && bodies({ findings: [], unread: [] }).owner === null, "with no finding, both issues close");

  // ---- The release, held by a High finding with no fixed version until it is mended or the owner has judged it
  let hold = vulnerableHold(found);
  ok(/has a High known vulnerability with no fixed version/u.test(hold ?? "") && /stuck-moss@2\.0\.0/u.test(hold ?? "") && !/mild-moss/u.test(hold ?? "") && mended(`FAIL: ${hold.split("\n")[0]}`), "a High finding with no fixed version holds the release, saying its mend; a low one does not", hold);
  writeFileSync(join(tmp, JUDGED), JSON.stringify({ judged: [{ package: "stuck-moss", advisory: GHSA("f"), yes: "The owner judged it not reached, 6 December 2026 (an invented record)." }] }));
  found = await auditHere(tmp, { get, configs: [["licences.json", false]] });
  ok(vulnerableHold(found) === null && heldBack(found.findings, found.judged).length === 0 && !/stuck-moss/u.test(bodies(found, found.judged, true).owner ?? ""), "once the owner has judged it, it holds the release no more and leaves the owner's list");
  ok(judgedOf(JSON.stringify({ judged: [{ package: "stuck-moss", advisory: GHSA("f"), yes: " " }] })).size === 0 && judgedOf("not json").size === 0, "a judgement with no word of the owner's, or a file of another form, judges nothing");
  // (the release reads the commit it would cut, each file as git shows it there: the core's config, its lock files and
  // the owner's judgements)
  const files = { ".github/licences.json": JSON.stringify({ lockfiles: ["package-lock.json"], ships: [] }), "package-lock.json": readFileSync(join(tmp, "package-lock.json"), "utf8") };
  const show = (f) => { if (!(f in files)) throw new Error(`no ${f} at that commit`); return files[f]; };
  ok(/stuck-moss@2\.0\.0/u.test(vulnerableHold(await auditAt(show, { get })) ?? ""), "the release asks the lock files of the commit it would cut, as the core's config names them there");
  files[JUDGED] = readFileSync(join(tmp, JUDGED), "utf8");
  ok(vulnerableHold(await auditAt(show, { get })) === null, "and reads the owner's judgements as that commit holds them");
  answers["https://registry.npmjs.org/mended-moss"] = { status: 503 };
  found = await auditHere(tmp, { get, configs: [["licences.json", false]] });
  ok(/could not be asked of their registries' advisories/u.test(vulnerableHold(found) ?? ""), "a package that could not be asked holds the release too: a High one could stand unseen", vulnerableHold(found));
} finally { rmSync(tmp, { recursive: true, force: true }); }

// ---- The look asks once a week, and files each body
const at = "2026-12-06T08:00:00Z", hoursAgo = (h) => new Date(Date.parse(at) - h * 3600000).toISOString().replace(/\.\d{3}Z$/u, "Z");
let runs = 0;
const find = () => { runs++; return [{ title: TITLES.vulnerable, what: "a task", unread: null }, { title: TITLES.unfixed, what: null, unread: null, owner: true }]; };
let ctx = { at, audited: hoursAgo(48) };
ok(auditOf(ctx, find).length === 0 && runs === 0, "within the week since the last audit, it asks nothing and leaves the issues as they stand");
ctx = { at, audited: hoursAgo(AUDIT_HOURS + 1) };
ok(auditOf(ctx, find).length === 2 && runs === 1 && ctx.audited === at && AUDITED.exec(recordBody({ at, carrier: "a test", audited: ctx.audited }))?.[1] === at, "a week on, it asks again, and the record says when");
ctx = { at, audited: null };
const lost = auditOf(ctx, () => [{ title: TITLES.vulnerable, what: null, unread: "x" }, { title: TITLES.unfixed, what: null, unread: "x", owner: true }]);
ok(lost.length === 2 && ctx.audited === null, "where nothing could be asked, the record keeps no audit, so the next run asks again");
let findings = auditFinding(() => ({ status: 0, stdout: JSON.stringify({ task: "fix these", owner: null }) }));
ok(findings[0].title === TITLES.vulnerable && findings[0].what === "fix these" && !findings[0].owner && findings[1].title === TITLES.unfixed && findings[1].what === null && findings[1].owner === true, "the audit's two bodies become the task's issue and the owner's, needs-owner", JSON.stringify(findings));
findings = auditFinding(() => ({ status: 3, stdout: "" }));
ok(findings.every((f) => f.what === null && f.unread), "where the audit could ask nothing, both issues stand as they are", JSON.stringify(findings));

// ---- The candidates to replace, in the state report (point 5)
const NOW = Date.parse("2026-12-06T12:00:00Z"), ago = (d) => new Date(NOW - d * 86400000).toISOString();
const doc = (name, last) => ({ name, time: { created: ago(3000), "1.0.0": last }, versions: { "1.0.0": { repository: `github:invented-org/${name}` } } });
const held = { "https://registry.npmjs.org/old-moss": doc("old-moss", ago(UNMAINTAINED + 5)), "https://registry.npmjs.org/deep-moss": doc("deep-moss", ago(UNMAINTAINED + 5)), "https://registry.npmjs.org/shut-moss": doc("shut-moss", ago(20)), "https://registry.npmjs.org/kept-moss": doc("kept-moss", ago(400)) };
const heldGet = async (url) => (held[url] ? { status: 200, json: held[url] } : url.endsWith("/shut-moss") ? { status: 200, json: { archived: true } } : { status: 404 });
const p = (name, direct = true) => ({ name, version: "1.0.0", path: `node_modules/${name}`, direct, by: direct ? [] : ["old-moss"], lockPath: "package-lock.json", nuget: false, sources: 0 });
const again = await lookAgain([p("old-moss"), p("deep-moss", false), p("shut-moss"), p("kept-moss")], { get: heldGet, now: NOW });
ok(again.replace.length === 2 && /old-moss@1\.0\.0: no release since/u.test(again.replace[0]) && /shut-moss@1\.0\.0: its repository, github\.com\/invented-org\/shut-moss, is archived/u.test(again.replace[1]), "of the packages it names itself, one with no release for two years and one whose repository is archived are candidates; one deep in another's tree and one released within two years are not", JSON.stringify(again.replace));
const report = (replace) => body({ core: false, month: "2026-12", measures: null, previous: null, overdue: [], holders: [], replace, scripts: "core/scripts" });
ok(report(again.replace).includes("**Packages to replace**\nEach a package the project names itself") && report(again.replace).includes(`- ${again.replace[0]}`), "the monthly state report lists each candidate to replace", report(again.replace));
ok(report([]).includes("**Packages to replace**\n- None:") && report(null).includes("**Packages to replace**\n- Not read:"), "none is said so, and one not read is said not read, never none");

// ---- The host's dependency alerts on (point 6), read from the host
const h = (alerts, admin = true) => ({ name: "o/r", repo: { body: { permissions: { admin } } }, alerts });
const unread = (f) => { try { f(); return false; } catch (e) { return e instanceof Unread; } };
ok(dependencyAlerts({}, h({ body: null })) === null, "alerts GitHub answers with no content are on");
ok(/switches them on \(`gh api -X PUT repos\/o\/r\/vulnerability-alerts`/u.test(dependencyAlerts({}, h({ why: "GitHub answered 404, which it gives an account that may not read it" })) ?? "") && alertsOwner(h(null)) === false, "off, as GitHub answers an admin, a session switches them on");
ok(unread(() => dependencyAlerts({}, h({ why: "GitHub answered 404" }, false))) && alertsOwner(h(null, false)) === true && unread(() => dependencyAlerts({}, h({ why: "gh gave no answer here" }))), "to a sign-in that is no admin, or with no answer, it is not read, never guessed, and the step is the owner's");

if (failed) { console.error(`${failed} failing`); process.exit(1); }
console.log("ok   audit.mjs, the look's weekly audit, the release's hold, the candidates to replace and the dependency alerts' step");
