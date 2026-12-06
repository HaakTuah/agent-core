#!/usr/bin/env node
// The registry's own audit of every lock file a project holds (floor rule 15, "A version known to be broken is not
// taken"; #650, points 2, 4 and 6): each package the lock files of the licence check's config (npm's "lockfiles", PyPI's
// "pypi") and of the NuGet check's hold, at its version, asked of its registry's database of known vulnerabilities
// (advisories.mjs, beside this file). In the core, its own config (.github/licences.json), so the packages its scripts
// run, installed from .packages/, and its tools' lock files are asked; in a project, the lock files its own configs
// name: what only the core can update is the core's own look's, never a project owner's. Run by the scheduled look once
// a week (look.mjs), in the core and in every project. It fails nothing (exit 0, save on a wrong option; "Nothing locks a
// project"): a finding with a fixed version is a task a session takes, as any update, through the lookup and the
// week's wait; one with none is listed for the owner (needs-owner); and in the core a High one with none holds the
// release (release.mjs) until it is mended or the owner has judged it. The owner's judgement stands in
// .github/judged.json, written in a pull request on the owner's word: { "judged": [{ "package": <its name>,
// "advisory": <the id or link the audit prints>, "yes": <the owner's word, as floor rule 4 records it> }] }. What a
// registry answers is a publisher's text: an advisory is named by its id and link alone. Node's own modules.
//
//   node core/scripts/audit.mjs           from the root: every lock file the configs name, each finding with its mend
//   node core/scripts/audit.mjs --look    the look's two issue bodies as JSON, { task, owner }, each null where nothing
//                                         is so; exit 3 where nothing could be asked
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseBounded } from "./guards.mjs";
import { fetched, registry, said } from "./lookup.mjs";
import { advised, line } from "./advisories.mjs";
import { CORE_CONFIG, configsOf, heldPackages } from "./held.mjs";
import { coreItself } from "./core-path.mjs";
import { readOwn } from "./own-read.mjs";
import { started } from "./started.mjs";
import { own } from "./own-mend.mjs";

export const JUDGED = ".github/judged.json";

/** The owner's judgements (.github/judged.json's text), as "<package>\0<advisory>" each; none where it is not there or
 *  not in its form. */
export function judgedOf(text) {
  let doc;
  try { doc = text ? parseBounded(text) : null; } catch { return new Set(); }
  const list = Array.isArray(doc?.judged) ? doc.judged : [];
  return new Set(list.filter((j) => typeof j?.package === "string" && typeof j?.advisory === "string" && typeof j?.yes === "string" && j.yes.trim()).map((j) => `${j.package}\u0000${j.advisory}`));
}

// Whether the owner has judged every advisory of a finding.
const judged = (f, set) => f.advisories.every((a) => set.has(`${f.name}\u0000${a.url ?? a.id}`) || set.has(`${f.name}\u0000${a.id}`));

/** The High findings with no fixed version the owner has not judged: what holds the core's release. */
export const heldBack = (findings, set = new Set()) => findings.filter((f) => !f.fixed && f.high && !judged(f, set));

/** The look's two bodies: `task`, the findings with a fixed version, each a task a session takes; `owner`, those with
 *  none the owner has not judged, the High ones marked; each null where there is none. */
export function bodies({ findings, unread }, set = new Set(), core = false) {
  const left = unread.length ? ["", `Not asked this time (${unread.length}): ${unread.slice(0, 20).join("; ")}${unread.length > 20 ? "; and more" : ""}.`] : [];
  const fixable = findings.filter((f) => f.fixed), stuck = findings.filter((f) => !f.fixed && !judged(f, set));
  const task = fixable.length ? [`Packages the project holds at a version its registry's database lists as vulnerable, each with a version that fixes it (\`core/scripts/audit.mjs\`, the registry's own audit, once a week; \`core/floor/topics/dependencies.md\`, rule 15). Each is a task a session takes alone, in a pull request of its own: it takes the fixed version as any update, through the lookup and the week's wait (\`core/tasks/updates.md\`). One listed as malicious goes at once, as floor rule 7 says. Nothing fails a pull request for it, and nothing waits on the owner.`,
    "", ...fixable.map((f) => `- ${line(f)}`), ...left].join("\n") : null;
  const owner = stuck.length ? [`Packages the project holds at a version its registry's database lists as vulnerable, with no version that fixes it (\`core/scripts/audit.mjs\`; \`core/floor/topics/dependencies.md\`, rule 15): the owner's to judge. A session that finds another package doing the job takes it in a pull request of its own and this item goes; else the owner judges it.${core ? " Each marked High holds the core's release (`scripts/release.mjs`) until it is mended or the owner has judged it, in `.github/judged.json`." : " Nothing fails a pull request for it."}`,
    "", ...stuck.map((f) => `- ${f.high ? "**High** " : ""}${line(f)}`), ...(task ? [] : left)].join("\n") : null;
  return { task, owner };
}

/** The audit at `root` of the configs `configs` names ([path, nuget] each; by default held.mjs's), asked with `get`:
 *  { findings, unread, asked, judged }. */
export async function auditHere(root, { get = fetched, configs: given = null } = {}) {
  const { configs, unread: unnamed } = given ? { configs: given, unread: [] } : await configsOf(root);
  // (an entry from anywhere but its registry is not asked of it: its name may be no public one; the lookup reports it)
  const held = heldPackages(root, configs), packages = held.packages.filter((p) => !p.from), unread = held.unread;
  const found = await advised(packages, { get, facts: (p) => registry(p, get, true, p.sources) });
  let text = null;
  try { text = readOwn(path.join(root, JUDGED), { root }); } catch { /* (none judged) */ }
  return { findings: found.findings, unread: [...unnamed.map(said), ...unread, ...found.unread], asked: packages.length, judged: judgedOf(text) };
}

/** What holds the cut of the commit whose lock files the audit `found` read (audit.mjs's auditHere; #650, point 4): a
 *  High known vulnerability with no fixed version the owner has not judged, or a package that could not be asked; null
 *  where none. */
export function vulnerableHold(found) {
  const held = heldBack(found.findings, found.judged);
  if (held.length) return [`a package it holds has a High known vulnerability with no fixed version, and the owner has not judged it (floor rule 15). Mend: take another package that does the job, in a pull request of its own, or, on the owner's word, name each advisory in ${JUDGED} as scripts/audit.mjs says; then start the release again.`, ...held.map((f) => `  ${line(f)}`)].join("\n");
  if (found.unread.length) return [`${found.unread.length} of the ${found.asked} packages it holds could not be asked of their registries' advisories, so a High one with no fixed version could stand unseen. Mend: start the release again once the registries answer.`, ...found.unread.slice(0, 20).map((u) => `  ${u}`)].join("\n");
  return null;
}

/** The packages a commit holds, as the core's own config names their lock files there, asked of their registries'
 *  advisories with `get`, with the owner's judgements it holds (the release's: release.mjs): each file's text given by
 *  `show`, written into a scratch folder, read there, and taken away. */
export async function auditAt(show, { get = fetched } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "core-release-locks-"));
  try {
    const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); };
    const config = JSON.parse(show(CORE_CONFIG));
    put(CORE_CONFIG, JSON.stringify({ lockfiles: config.lockfiles ?? [], pypi: config.pypi ?? [], ships: [] }));
    for (const f of [...(config.lockfiles ?? []), ...(config.pypi ?? [])]) put(f, show(f));
    try { put(JUDGED, show(JUDGED)); } catch { /* (none judged) */ }
    return await auditHere(root, { get, configs: [[CORE_CONFIG, false]] });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

if (started(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.some((a) => a !== "--look")) { console.error(own`FAIL: it takes --look, and nothing else. Mend: run node core/scripts/audit.mjs [--look]`); process.exit(2); }
  const root = process.cwd(), found = await auditHere(root);
  if (args.includes("--look")) {
    console.log(JSON.stringify(bodies(found, found.judged, coreItself(root))));
    process.exit(found.asked && found.unread.length >= found.asked ? 3 : 0);
  }
  for (const f of found.findings) console.log(line(f));
  for (const u of found.unread) console.log(`not asked: ${u}`);
  console.log(`${found.findings.length ? `${found.findings.length} of` : "ok   none of"} the ${found.asked} package${found.asked === 1 ? "" : "s"} asked ${found.findings.length === 1 ? "has" : "have"} a known vulnerability (\`core/scripts/audit.mjs\`)${found.unread.length ? `; ${found.unread.length} not asked` : ""}`);
}
