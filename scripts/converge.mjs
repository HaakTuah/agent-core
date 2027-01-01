// The one process that takes the core into a repository (#1083; core-changes/projects.md, "One process takes the core in"): run from a
// project's root, by the starter kit (init.mjs) and by every sync (sync.mjs), it writes what the core owns, from the
// kit's templates of the copy it lies in and what the project holds (fresh.mjs, `kind`), so that a new project and one
// at any earlier copy end in the same state, and run again it changes nothing. The core owns three kinds of file:
//   - its whole files: each workflow, Dependabot config, issue form, hooks' settings and tool entry file the kit writes.
//     One is the core's where it is not there, where it carries the core's mark (its first line, `MARK` in init.mjs, in
//     a workflow and Dependabot's config), or where it is, but for its mark and its pins, what this kit or an earlier
//     one (`--older`) writes for the project. The kit leaves an existing Dependabot file in place when Rust
//     discovery is incomplete. It writes the other files it owns whole and names what it leaves alone.
//   - its part of a rule file of the project's own (AGENTS.md, CLAUDE.md): the lines between `BEGIN` and `END`, or,
//     before there were marks, the one run of import lines (each line "@" and a path) every line of which a kit
//     writes; that part alone is written, every byte outside it kept, and a file with no such run gets it at its end;
//   - the rest of what the kit writes (the manifest, SECURITY.md, the threat model, the progress file, the choice
//     records, the checks' configs): the project's own from its first commit, written only where it is not there, and
//     only at the first copy (--first): later, each is a step's to ask, with the baseline a config needs beside it.
// A workflow of the core's whose check the one job of the core.yml it ends with runs (a private project's copies,
// description, signature and NuGet calls an earlier kit wrote) is taken out, so it runs once (core-owned.mjs, FOLDED);
// so is each tool's file of the core's for a module read on need that the kit no longer writes (kit-skills.mjs, gone),
// and each part of a tool's own that an earlier kit wrote where the project uses no such tool (`unused`; #2370).
// A file named in the manifest's "Differences" (a line that quotes its path) is the project's, and never written or
// taken out. A
// value the project gives that lands in a file written (the owner's login, the project's name, the folders of npm and
// NuGet, the pin, the copy's path) is held to its form first (floor topic 5), and where one is not, nothing is
// written; so too where the host cannot say whether the repository is private (fresh.mjs, `kind`). Nothing is written
// through a link. It commits and pushes nothing. Node's own modules, git and gh.
// Last line: yes
// Done: keep --write-entries from adding a new block, writing any other file or removing anything.
// Refuse unsafe workflow inputs before applying a plan and fail new drift in marked files.
//
//   node core/scripts/converge.mjs [--older <dir>]          what it would write, and what it leaves as the project's
//   node core/scripts/converge.mjs --write [--older <dir>]  writes it, and takes out (<dir>: a folder of earlier kits, each a folder
//                                                           holding setup/template/, as sync.mjs gives fresh.mjs)
//   ... --write-entries                                     sync proposal: only existing blocks, report the rest
//   ... --first                                             at the first copy (sync.mjs): the project's own files too
// Its key-merge mode (#1095, point 5), `merged` below, adds to each check's config that stands the kit's keys it lacks,
// keeping every value of the project's; a config being the project's own, the steps' writers run it after a sync
// (steps.mjs --write), never the sync's own pull request, which stays pure (floor rule 8).
//
//   node core/scripts/converge.mjs --check --base <rev>     the check (checks.mjs runs it in the copies part, in
//                                                           core.yml's job and copies.yml's, the base in CONVERGE_BASE):
//                                                           fails where the pull request changed a file or part the
//                                                           core marks and it is not as the core writes it
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { copyAt } from "./workflow-calls.mjs";
import { entryPaths, fresh, kind } from "./fresh.mjs";
import { privateOf } from "./host-private.mjs";
import { BLOCKS, CORE_YML, FOLDED, SKILLS, blockOf, dropped, keysMerged, lf, marked, whole } from "./core-owned.mjs";
import { NAME, linked, named } from "./init.mjs";
import { placeAt, readAt } from "./rule-files.mjs";
import { READ_MOST } from "./own-files.mjs";
import { DEFAULT, MANIFEST, readCore } from "./core-path.mjs";
import { MIB } from "./own-read.mjs";
import { workflowPaths } from "./kit-paths.mjs";
import { DEPENDABOT, TEMPLATES, absentPolicy, kitChange } from "./kit-files.mjs";
import { inheritedPolicy } from "./rust-versions.mjs";
import { EVERY_TOOL, TOOL_PARTS } from "./kit-tool-parts.mjs";
import { gone } from "./kit-skills.mjs";
import { configs, plain, project } from "./steps.mjs";
import { where as shapeAt } from "./shape.mjs";
import { Unwritten, put, writable } from "./step-writers.mjs";
import { inside } from "./step-paths.mjs";
import { asText } from "./guards.mjs";
import { started } from "./started.mjs";
import { requiredOf } from "./schemas.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
import { TOOL_FOLDERS, toolSigns } from "./manifest-reads.mjs";
import { issueForms, kitForm, reportForms } from "./issue-forms.mjs";
import { shown } from "./step-checks.mjs";
guardProcess();

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/u;
const FOLDER = /^(\.|[A-Za-z0-9_][A-Za-z0-9._-]*(\/[A-Za-z0-9_][A-Za-z0-9._-]*)*)$/u;
const COPY = /^[A-Za-z0-9_][A-Za-z0-9._-]*(\/[A-Za-z0-9_][A-Za-z0-9._-]*)*\/$/u;

// What of the project's values does not hold to its form, each a line with its mend, the kind the host could not say
// first; none, an empty list.
export function unformed(p, { o, pin, unread = null }) {
  const bad = unread ? [unread] : [];
  if (!LOGIN.test(o.owner)) bad.push(own`the owner's account in core-manifest.md is no GitHub login. Mend: write the row *owner's account* with one login, letters, digits and hyphens`);
  if (!named(o.name)) bad.push(own`the project's name, AGENTS.md's first heading, is not ${NAME}. Mend: write the name so in that heading`);
  for (const [key, what] of [["packages", "the lock file of npm"], ["nuget", "NuGet's solution"]]) {
    if (o[key] !== undefined && !FOLDER.test(o[key])) bad.push(own`the folder of ${what}, as the project's calls and files name it, is not a folder inside the project in plain letters, digits, ".", "_" and "-". Mend: move it to such a folder, or name it so in the call`);
  }
  if (!/^[0-9a-f]{40}$/u.test(pin)) bad.push(own`core-manifest.md's "Core:" line has no full commit SHA. Mend: write the line as the sync writes it`);
  if (!COPY.test(copyAt(p))) bad.push(own`the copy's path in core-manifest.md's "Core:" line is not a folder in plain letters, digits, ".", "_" and "-". Mend: name it so`);
  return bad;
}

// Whether a path the kit writes lies outside the project (a row of the manifest that places it with ".." or from the
// root): floor rule 13 and topic 5.
const outside = to => { try { inside(to, "the path"); return false; } catch { return true; } };

// What the process does to the project `p`: [{ to, text }] to write, [{ to }] to take out, [{ to, why }] left as the
// project's. `kit` is what this kit writes for it ([path, text]), `older` the earlier kits', `exists` whether a path from
// the project's root is there (an import's, in a rule file), `leads` the paths a path in the copy
// that the core's rules left leads to, each from the project's root (moved.mjs, `leadsFrom`, read from the copy, never
// from a file of the project's: #1272, point 2; #2472), none for any other. A workflow of the core's whose check the one job of the
// core.yml the project ends with runs (`FOLDED`) is taken out, where it carries the core's mark or is, mark and pins
// aside, an earlier kit's text, so that check runs once (#1101, point 2): a private project's earlier kit wrote the
// copies, description, signature and NuGet calls that the one job folds.
export function plan(p, kit, older = [], { first = false, exists = undefined, leads = undefined } = {}) {
  const write = [], left = [], { there: present, stub } = entryPaths(p, exists, leads);
  const forms = issueForms(p, kit, older), render = workflowPaths(p, older);
  let core;
  const declared = to => p.differences.some(l => l.includes(`"${to}"`));
  for (const to of forms.project.filter(kitForm).filter(f => !declared(f))) {
    left.push({ to, why: "is not the core's. The project keeps its own issue forms" });
  }
  for (const entry of forms.write) {
    const [to, want] = entry;
    if (declared(to)) continue;
    if (!first && !whole(to) && !BLOCKS.includes(to)) continue;
    const { now, why } = target(p, to);
    if (why) { left.push({ to, why }); continue; }
    const r = kitChange(entry, now, older.map(k => k.find(([f]) => f === to)?.[1]).filter(t => t !== undefined), present, stub);
    if (r.left) {
      left.push({ to, why: r.left });
      if (r.text === undefined) continue;
    }
    // Test ownership against the unmodified kit first: substituting paths there could
    // reclaim an unmarked workflow whose only customisation was its config.
    const text = render(to, r.text ?? want);
    if (text === null) return { write: [], remove: [], left, forms, bad: own`${to} needs a check path that cannot be written safely. Mend: give each check one literal, plain file path inside the project in all its calls and run the process again` };
    if (to === CORE_YML) core = text;
    if (r.text !== undefined && (now === null || lf(now) !== lf(text))) write.push({ to, text, existingPart: r.existingPart });
  }
  return { write, forms, remove: [...dropping(p, kit, older, write, left, core), ...gone(p, kit, older, linked), ...unused(p, kit, older, left)], left };
}

// Missing files can be written. Unreadable files and paths that could lead
// outside the project are left alone, even when the kit owns the path.
function target(p, to) {
  if (outside(to)) return { why: "lies outside the project, where the manifest places it: never written" };
  const link = linked(p.root, to);
  if (link) return { why: `stands under the link ${link}, which the process never writes through` };
  try { fs.lstatSync(path.join(p.root, to)); } catch { return { now: null, why: absentPolicy(to, p.skipped) }; }
  const now = p.read(to, true);
  return now === null ? { why: "is no regular file the process can read: left as it is" } : { now };
}

// The text of an existing plain file considered for removal, or null where it is missing or unreadable.
function regularText(p, to) {
  let file = false;
  try { file = fs.lstatSync(path.join(p.root, to)).isFile(); } catch { /* (not there) */ }
  return file ? p.read(to, true) : null;
}

// A tool's own parts in a project that uses no such tool (#2370), [{ to }]: each file the kit writes only where the
// project uses its tool (kit-tool-parts.mjs, TOOL_PARTS) that this kit does not write here and that stands as a kit wrote
// it, mark and pins aside (`older`: the earlier kits', and this one's, each rendered for a project that uses every
// tool). One that stands otherwise is the project's: left, and named in `left` with why. Never one named in
// "Differences", nor under a link. The tool's files for the modules read on need go with the rest of those (`gone`).
function unused(p, kit, older, left) {
  const kept = new Set(kit.map(([to]) => to)), remove = [];
  for (const { to, tool } of TOOL_PARTS.filter(part => !kept.has(part.to))) {
    if (p.differences.some(l => l.includes(`"${to}"`)) || linked(p.root, to)) continue;
    const now = regularText(p, to);
    if (now === null) continue;
    if (dropped(to, now, older.map(k => k.find(([f]) => f === to)?.[1]).filter(t => t !== undefined))) remove.push({ to });
    else left.push({ to, why: `is a part of the tool \`tools/${tool}\` is for, which the kit writes only where the project uses that tool (a file of its own in the tool's folder, or the tool named in a row of the manifest's "Tools" table), and stands otherwise than a kit wrote it: left as it is` });
  }
  return remove;
}

// The core's workflows to take out now that the one job of core.yml runs their checks, [{ to }]:
// only where the process ends with the kit's core.yml (written now, or standing as the kit writes it), each check its
// one job folds by a key of its `with:`, and never one this kit writes, nor one named in "Differences". A workflow of
// the project's at a path an earlier kit wrote is named in `left`.
function dropping(p, kit, older, write, left, want) {
  const ends = want !== undefined && !left.some(l => l.to === CORE_YML) && !p.differences.some(l => l.includes(`"${CORE_YML}"`))
    && (write.some(w => w.to === CORE_YML) || lf(p.read(CORE_YML, true) ?? "") === lf(want));
  if (!ends) return [];
  const kept = new Set(kit.map(([to]) => to)), remove = [];
  for (const to of Object.keys(FOLDED).filter(f => !kept.has(f) && new RegExp(`^ {6}${FOLDED[f]}: `, "mu").test(want))) {
    if (p.differences.some(l => l.includes(`"${to}"`)) || outside(to) || linked(p.root, to)) continue;
    const now = regularText(p, to);
    if (now === null) continue;
    const before = older.map(k => k.find(([f]) => f === to)?.[1]).filter(t => t !== undefined);
    if (dropped(to, now, before)) remove.push({ to });
    else if (before.length) left.push({ to, why: "is the project's own workflow at a path an earlier starter kit wrote: left as it is" });
  }
  return remove;
}

// The kit's files for the project (the configs fresh.mjs adds beside them left out: those are the starter kit's and
// the steps' to write, with what the project holds) and the earlier kits', each [path, text], this kit's own parts for
// each tool first among them (`everyTool`), so that a part this kit wrote while the project used its tool is known too.
export function kits(p, older, k = kind(p)) {
  const kit = fresh(p, path.join(HERE, TEMPLATES), { kitOnly: true, k });
  const before = [fresh(p, path.join(HERE, TEMPLATES), { kitOnly: true, k: everyTool(k) }), ...(older ? fs.readdirSync(older).flatMap(d => asEarlier(p, path.join(older, d, TEMPLATES), k)) : [])];
  return { kit, before };
}

// A project's kind as one that uses every tool the kit has own parts for: a kit rendered for it holds each such part, as
// kits before #2370 wrote them into every project and later ones into a project that used the tool.
export const everyTool = k => ({ ...k, o: { ...k.o, tools: EVERY_TOOL } });
// The file a commit of the core holds from #2370 on, the entry of the sync notes that came with it: pure-sync.mjs,
// which renders the kit of any pin through its own checkout, reads by it whether the kit at a pin wrote a tool's own
// parts by the project's use or, as every kit before, into every project.
export const PARTS_BY_USE = "setup/sync-notes/860-a-tool-s-own-parts-only-where-the-tool-is-used.md";

// An earlier kit's files for the project, to know a file of the core's by: as this checkout renders the kit for its
// kind, with every tool's own parts (`everyTool`), and, for a private one, also as kits before #375 and #376 wrote it
// (its workflows not yet one job, nor started only once a pull request is ready), which this checkout's renderer would
// otherwise put in a form that kit never wrote. Only what is written comes from the kit at the pin. `opts`: fresh.mjs's.
export function asEarlier(p, templates, k, opts = {}) {
  const all = everyTool(k);
  return [fresh(p, templates, { ...opts, k: all }), ...(k.o.private ? [fresh(p, templates, { ...opts, k: { ...all, o: { ...all.o, private: undefined } } })] : [])];
}

// The key-merge mode (#1095, point 5): each check's config that stands in the project at `root` (the copies check's, the
// shape check's, the licence check's, its audit's, and the NuGet check's where it is a file of its own, each at the path
// the project runs it with), the kit's keys it lacks added and the project's values kept (core-owned.mjs, `keysMerged`),
// as steps.mjs --write runs it, in the form of its writers' report: { lead, wrote } where it wrote, { lead, why } where
// it could not; none where every config holds the kit's keys. A config not there, or one a check reads from a file
// that cannot be told (check-configs.mjs, Unread), is left to its step; one with changes not yet committed (`busy`), no
// regular file of the project's own, or no JSON object, is never written. The kind is read with no question to the host:
// no config the kit writes differs by whether the repository is private.
export const MERGED = "the kit's keys in the checks' configs (#1095, point 5)";
// (a key whose absence its check fails is never added, at any depth: it asks a judgement, as the licence check's "ships"
// and "scan"'s "served", what reaches users, do, and stays its step's to ask; read from each check's schema, the audit's
// "entries" from licences.mjs, `auditEntries`, which no schema holds)
const asksOf = which => which === "audit" ? { required: ["entries"], keys: {} } : requiredOf(which);
export function merged(root, busy) {
  const p = project(root), k = kind(p, {}), at = configs(p);
  // (each path with the schema its config is held to, the NuGet check's being the licence check's; a path two configs of
  // different checks name, the audit's the licences file's own, say, is merged by neither: whose keys it asks cannot be told)
  const named = [[at.copies, "copies"], [shapeAt(p.manifest), "shape"], [at.audit, "audit"], [at.licences, "licences"], [at.nuget, "licences"]].filter(([f]) => f);
  const which = new Map(), out = [], wrote = [];
  for (const [f, w] of named) which.set(f, which.has(f) && which.get(f) !== w ? null : w);
  for (const [to, want] of fresh(p, undefined, { k }).filter(([f]) => which.has(f) && !p.differences.some(l => l.includes(`"${f}"`)))) {
    const now = p.read(to, true);
    if (now === null) continue;
    if (!which.get(to)) { if (!out.some(o => o.why?.startsWith(`\`${to}\` is named`))) out.push({ lead: MERGED, why: `\`${to}\` is named as the config of two checks, so the kit's keys are not added: left as it is` }); continue; }
    const r = keysMerged(now, want, asksOf(which.get(to)));
    if (r.left) { out.push({ lead: MERGED, why: `\`${to}\` ${r.left}` }); continue; }
    if (!r.text) continue;
    try { writable(p, to, busy); put(p, to, r.text); } catch (e) { if (!(e instanceof Unwritten)) throw e; out.push({ lead: MERGED, why: plain(e.message, root), ...(e.file ? { busy: e.file } : {}) }); continue; }
    wrote.push(to);
  }
  return wrote.length ? [{ lead: MERGED, wrote, mend: null }, ...out] : out;
}

// The required upgrade reads one exact result on stderr. Only a completed write
// earns "written". Ordinary callers still get the full reasons and mends.
const kitResult = process.argv[2] === "--write" && process.argv.includes("--kit-result");
function refused(reason, details) {
  process.exitCode = 1;
  if (kitResult) process.stderr.write(reason);
  else for (const line of details) console.error(line);
}

function run(argv) {
  const root = process.cwd(), p = project(root);
  const at = argv.indexOf("--older"), older = at < 0 ? null : argv[at + 1];
  // (checks.mjs runs it as a check of the copies part, with the base in CONVERGE_BASE and no argument)
  if (argv.includes("--check") || process.env.CONVERGE_BASE !== undefined) return check(p, argv.includes("--base") ? argv[argv.indexOf("--base") + 1] : process.env.CONVERGE_BASE);
  const host = privateOf(p.root), k = kind(p, host), bad = unformed(p, k);
  // (the check's own mend ends each line, so the printer gives it as its field: own-mend.mjs)
  if (bad.length) return refused(host.reason ?? "generation", bad.map(b => `FAIL the process wrote nothing, since ${b}`));
  const { kit, before } = kits(p, older, k);
  const out = kit.map(([to]) => to).filter(outside);
  if (out.length) return refused("generation", out.map(to => own`FAIL ${to}, where core-manifest.md places a file the kit writes, lies outside the project. Mend: name a path inside the project in that row; the process wrote nothing.`));
  const proposal = plan(p, kit, before, { first: argv.includes("--first") });
  if (proposal.bad) return refused("generation", [`FAIL the process wrote nothing, since ${proposal.bad}`]);
  const scope = argv.includes("--write-entries");
  if (scope) {
    const entries = proposal.write.filter(w => w.existingPart);
    applied(root, entries, []);
    console.log(`Existing entry blocks written: ${entries.map(w => w.to).join(", ") || "none"}. Remaining kit changes below need separate review.`);
    proposal.write = proposal.write.filter(w => !entries.includes(w));
  }
  const writing = !scope && argv.includes("--write");
  if (writing) applied(root, proposal.write, proposal.remove);
  report(p, proposal, writing);
  if (writing && kitResult) process.stderr.write("written");
}

function report(p, { write, remove, left, forms }, writing) {
  const settled = left.length ? "" : " are as the core writes them";
  console.log(write.length ? `The core's files and parts ${writing ? "written" : "to write (--write writes them)"} (\`core/scripts/converge.mjs\`): ${write.map(w => w.to).join(", ")}.` : `The core's files and parts${settled} (\`core/scripts/converge.mjs\`): nothing to write.`);
  if (remove.length) console.log(`The core's files its kit no longer writes for this project, ${writing ? "taken out" : "to take out (--write takes them out)"}: ${remove.map(r => r.to).join(", ")}.`);
  if (left.length) console.log(`Left as the project's, each a difference the manifest's "Differences" declares on the owner's word or a task the project's agents take:\n${left.map(l => `- ${l.to} ${l.why}`).join("\n")}`);
  reportForms(forms);
  const tools = toolsRead(p, [...remove, ...left]);
  if (tools.length) console.log(`What the process read of each tool whose own parts the kit writes only where the project uses it (\`core/scripts/manifest-reads.mjs\`, \`toolSigns\`):\n${tools.join("\n")}`);
}

// What the process read of each tool the kit has own parts for (#2370), a line each, where the plan takes out or leaves
// a file in one of those tools' folders: used, and by which sign, or not, and how the project says otherwise. The file
// and the row are the project's text, each shown with its control characters and backticks as "?" (step-checks.mjs).
function toolsRead(p, paths) {
  const mods = [...EVERY_TOOL];
  if (!paths.some(({ to }) => mods.some(n => TOOL_FOLDERS[n].some(t => t.endsWith("/") ? to.startsWith(t) : to === t)))) return [];
  const signs = toolSigns({ manifest: p.manifest, files: p.files });
  return mods.map(n => {
    const { file, row } = signs[n], name = n.replace(/\.md$/u, "");
    if (file) return `- ${name}: used, by a file of the project's own in its folder, \`${shown(file)}\``;
    if (row) return `- ${name}: used, by a row of the manifest's "Tools" table that names it, "${shown(row)}"`;
    return `- ${name}: not used: no file of the project's own in ${TOOL_FOLDERS[n].map(t => `\`${t}\``).join(", ")}, and no row of the manifest's "Tools" table names it; a row there naming ${name} says the project uses it, and the next run writes its parts again`;
  });
}

// What the plan writes and takes out, done in the project at `root`.
function applied(root, write, remove) {
  for (const { to, text } of write) {
    fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
    fs.writeFileSync(path.join(root, to), text);
  }
  for (const { to } of remove) fs.rmSync(path.join(root, to));
}

// core.yml's check: of the paths the pull request changed against `base`, each the core marks (a whole file whose first
// line is the core's mark, a rule file holding the core's part, a skill of the kit's whatever it holds) must be as this
// copy writes it. What the pull request did not change is never read, so nothing that stood fails here
// (core-changes/projects.md, "Nothing locks a project").
function check(p, base) {
  if (!base) { console.log("the core's files and parts are read on a pull request alone: nothing to read"); return; }
  const changed = gitExec(["diff", "--name-only", "--no-renames", `${base}...HEAD`], { cwd: p.root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\n").filter(Boolean);
  const k = kind(p), bad = unformed(p, k);
  if (bad.length) { console.log(`the core's files and parts could not be read against the kit: ${bad.join("; ")}`); return; }
  const { kit } = kits(p, null, k), render = workflowPaths(p);
  let standing;
  const before = to => (standing ??= baseTargets(p.root, base, k.o.private)).get(to);
  let reported = false;
  for (const [to, want, defer] of kit) {
    if (!changed.includes(to) || p.differences.some(l => l.includes(`"${to}"`))) continue;
    const verdict = judged(p, base, to, want, render, before, defer, k.o.rust);
    if (!verdict) continue;
    reported = true;
    if (verdict !== "stale") process.exitCode = 1;
    console.log(finding(p, to, verdict, defer));
  }
  if (!reported) console.log("the core's files and parts the pull request changed are as the core writes them");
}

// Each path as text alone, where the manifest places it. Use the writer's own
// repair when it would keep a policy even after another run with --write.
function finding(p, to, verdict, defer) {
  if (verdict === "unreadable") return own`FAIL ${asText(to)}: the changed policy is unavailable. Mend: restore the committed file in a full checkout and rerun the check`;
  if (defer) {
    const reason = verdict === "wrong" ? `FAIL ${asText(to)}: the kit cannot verify this marked policy`
      : `${asText(to)}: the core's file stood otherwise before this pull request: reported, not failed`;
    return `${reason}. ${defer}`;
  }
  if (verdict === "stale") return `${asText(to)}: ${BLOCKS.includes(to) ? "the core's part of it" : "the core's file"} stood otherwise than the core writes it before this pull request, which ${BLOCKS.includes(to) ? "left that part as it was" : "did not bring it nearer"}: reported, not failed. Mend, in a task: run \`node ${copyAt(p)}scripts/converge.mjs --write\` and commit what it writes.`;
  return own`FAIL ${asText(to)}: ${BLOCKS.includes(to) ? "the core's part of it" : "the core's file"} is not as the core writes it for this project at its pin. Mend: run \`node ${copyAt(p)}scripts/converge.mjs --write\`, which writes it again, and commit it; or, to keep the change as the project's own, ${BLOCKS.includes(to) ? "write it outside the core's part" : `${SKILLS.test(to) ? "" : "take out its first line, the core's mark, and "}name the file in core-manifest.md's "Differences" on the owner's word`}.`;
}

const ours = (to, text) => BLOCKS.includes(to) ? blockOf(text) !== null : SKILLS.test(to) || (marked(to) && /^# The core's file:/u.test(text));

// A missing working file or failed blob read does not prove absence from a commit.
const inTree = (p, revision, to) => gitExec(["ls-tree", "-z", "--end-of-options", revision, "--", to],
  { cwd: p.root, stdio: ["ignore", "pipe", "ignore"] }).length > 0;

function matchesTarget(to, now, want, render) {
  if (BLOCKS.includes(to)) return lf(blockOf(now)) === blockOf(want);
  const expected = render(to, want);
  return expected !== null && lf(now) === lf(expected);
}

// Of one file the pull request changed, `to`, the kit writing `want`: null where it is no file or part the core
// marks or is as the core writes it; "stale" where it stood otherwise on the base and the pull request left the part
// as it was, or did not bring the file back (reported, never failed); else "wrong".
function judged(p, base, to, want, render, before, defer, rust) {
  const now = p.read(to, true);
  if (now === null) return to === DEPENDABOT && inTree(p, "HEAD", to) ? "unreadable" : null;
  if (!ours(to, now)) return null;
  const matches = matchesTarget(to, now, want, render);
  if (matches && !defer) return null;
  const was = atBase(p, base, to), part = t => lf(blockOf(t) ?? "");
  // A partial candidate can be created but never substituted.
  if (was === null) return matches && !inTree(p, base, to) ? null : "wrong";
  if (matches && lf(was) === lf(now)) return null;
  if (BLOCKS.includes(to)) return part(was) === part(now) ? "stale" : "wrong";
  return priorDrift(to, was, now, want, before, rust);
}

// Only an existing, marked file can have a difference inherited from the base.
function priorDrift(to, was, now, want, before, rust) {
  if (!ours(to, was) || lf(was) === lf(want)) return "wrong";
  const prior = usesProject(to) ? before(to) : { text: want };
  if (typeof prior?.text !== "string" || lf(was) === lf(prior.text)) return "wrong";
  if (to === DEPENDABOT && (rust || prior.defer) && !inheritedPolicy(was, now, prior, rust, want)) return "wrong";
  return "stale";
}

// Only a changed workflow or update policy that the kit cannot verify needs the
// base's own calls, file types and manifest. Never use the new paths to judge old drift.
const usesProject = to => to.startsWith(".github/workflows/") || to === DEPENDABOT;
function baseTargets(root, base, priv) {
  const listed = gitExec(["ls-tree", "-r", "-z", "--name-only", "--end-of-options", base], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }).split("\0").filter(Boolean);
  const place = placeAt(base), read = readAt(base, place, { bound: READ_MOST });
  const copyPath = readCore(readAt(base, place, { bound: MIB })(MANIFEST)).path ?? DEFAULT;
  const p = { ...project(root, { listed, read }), copyPath, regular: place.regular };
  const k = kind(p, { private: priv }), render = workflowPaths(p);
  // Every listed name protects a current request from removal. Inheriting
  // earlier settings requires a regular file, even beyond the scan limit.
  const rust = k.o.rust;
  const inputs = rust && { has: file => rust.inputs.has(file) && place.regular(file) };
  return new Map(fresh(p, undefined, { kitOnly: true, k }).filter(([to]) => usesProject(to))
    .map(([to, text, defer]) => [to, { text: render(to, text), defer, inputs }]));
}

// The file `to` as the base holds it, or null where it holds none.
function atBase(p, base, to) {
  try { return gitExec(["show", `${base}:${to}`], { cwd: p.root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 }); } catch { return null; }
}

if (started(import.meta.url)) {
  try { run(process.argv.slice(2)); } catch (e) {
    refused("generation", [own`FAIL: the process could not read the project (${String(e.message).split("\n")[0].slice(0, 160)}). Mend: run it from the project's root, a git repository that holds core-manifest.md`]);
  }
}
