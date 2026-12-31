// A project beside a fresh start (core-changes/projects.md, "Nothing locks a project"; core archive 215): what the starter kit of the
// copy this file lies in would write for a new project set up as this one is today (its kind, below),
// against what the project holds, so that an earlier sync taken in part, or a row filled poorly, shows where no step's
// check reads it (steps.mjs, beside this file). It lists each difference: a file the kit writes that the project lacks
// (the configs beside its templates too, at the paths the project names for them: kit-paths.mjs); of the core's part of
// AGENTS.md and CLAUDE.md, a line of the kit's it lacks, and of an issue form, a paragraph of the kit's the project holds
// nowhere there (spacing made one: a reflowed line is none); of a workflow or the hooks' settings, a line of the kit's
// it lacks (a pin and its version comment made one, as a sync moves them); of a
// check's config and of the list of what holds the project's own rules, a key of the kit's it lacks. The kit's other
// Markdown, which the one process never writes where it stands (the manifest, SECURITY.md, the threat model, the choice
// records), is compared only for being there; the progress file and a paragraph the kit leaves to the project ("FILL
// IN") not at all (#1361, points 27 and 28), but for the one line of AGENTS.md and of SECURITY.md that points to the
// floor's rules and the review guidelines (POINTERS). Each difference is declared in the manifest's "Differences" on the
// owner's word, by a line quoting the file's path ("AGENTS.md"), so that file is not compared, or is a task the
// project's agents take; one in the core's part of AGENTS.md or CLAUDE.md is mended by converge.mjs alone, a
// declaration of those files stopping the sync writing the part, and the part of one declared that has gone stale is
// listed, to take the declaration out (mendOf). The kind is read from the project: owner and name from the manifest and AGENTS.md, npm and NuGet from its calls
// to the core's signature and NuGet checks and a lock or project file of its own, a private repository from its host
// (host-private.mjs; #1095, point 1), never from which workflows stand, a game from "Kinds:" or the old "Modules: all", its previews and the
// versions check from its calls to preview.yml and versions.yml, the tools it uses from its own files in their folders
// and its manifest's "Tools" table (manifest-reads.mjs, `toolsUsed`; #2370). Where the host cannot say whether it is private,
// nothing is compared, and the report says so with the mend. Given earlier kits (the sync gives those of each pin the
// manifest named and of every release), it lists too what the project still holds of theirs that the kit no longer
// writes, and where that is a paragraph or line the kit reworded, one line showing the words that differ (#1265, point
// 2). It reads only and fails nothing. Node's own modules and git only.
//
//   node core/scripts/fresh.mjs                   from a project's root: the differences, or that there are none
//   node core/scripts/fresh.mjs --older <dir>     and, of each folder under <dir> that holds an earlier copy's
//                                                 setup/template/, what the project still holds that the kit left
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KIT as CHOICES, where } from "./choices-records.mjs";
import { rustAdvice, rustFiles } from "./rust-updates.mjs";
import { BUILD, FILES, TEMPLATES, VERSIONS, absentPolicy, files, licences, sizes } from "./kit-files.mjs";
import { MANIFEST, hooksAt, readCore } from "./core-path.mjs";
import { MODULES, leftOut, projectKinds } from "./reading.mjs";
import { toolsUsed } from "./manifest-reads.mjs";
import { ownerOf } from "./releases.mjs";
import { KIT as SHAPE, where as shapeAt } from "./shape.mjs";
import { READERS } from "./shape-readers.mjs";
import { started } from "./started.mjs";
import { KIT_CONFIGS, packagesFolder } from "./check-configs.mjs";
import { Unread, callers, copyAt, folded } from "./workflow-calls.mjs";
import { atCopy } from "./step-checks.mjs";
import { privateOf } from "./host-private.mjs";
import { OWN as OWN_HOLDERS } from "./holders-own.mjs";
import { call as callOf, configs, plain, project } from "./steps.mjs";
import { ownPaths, shapeBaseline } from "./kit-paths.mjs";
import { issueForms } from "./issue-forms.mjs";
import { BLOCKS, SKILLS, locatePart, partOf, stubOf, whole } from "./core-owned.mjs";
import { leadsFrom, movedMap } from "./moved.mjs";
import { coreFiles, skillAt } from "./kit-skills.mjs";
import { readOwn } from "./own-read.mjs";
import { own as ownMend } from "./own-mend.mjs";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// (a call that cannot be read, a workflow in a form the core's reader does not know, counts as none here: steps.mjs
// reports it)
const call = (p, name) => { try { return callOf(p, name); } catch { return null; } };
// What the project's first call to the core's workflow `name` passes as its input `key`: undefined where it calls none
// or its workflows cannot be read, null where the call passes none.
const calledWith = (p, name, key) => { const c = call(p, name); return c ? c.with?.[key] ?? null : undefined; };
// The build a game's previews run after: the one name of the workflow_run of the file that calls the core's
// preview.yml, in the form the kit writes it (kit-files.mjs, BUILD); undefined where none calls it or the name is another.
function previewBuild(p) {
  let first; try { [first] = callers(p, "preview.yml"); } catch { return undefined; }
  const after = first && p.workflows[first.slice(".github/workflows/".length)]?.yaml?.on?.workflow_run?.workflows;
  const one = Array.isArray(after) && after.length === 1 ? after[0] : after;
  return typeof one === "string" && BUILD.test(one) ? one : undefined;
}
// A game's previews and the versions check, as the kit's options: { pages, versions } where the project calls them.
function calledKind(p) {
  const o = {}, build = previewBuild(p), listed = calledWith(p, "versions.yml", "config");
  if (build !== undefined) o.pages = build;
  if (listed !== undefined) o.versions = typeof listed === "string" && /^[A-Za-z0-9_][A-Za-z0-9._/-]*\.json$/.test(listed) && !listed.includes("..") ? listed : VERSIONS;
  return o;
}
// Whether the project calls the NuGet check: the core's nuget.yml, or core.yml with its input nuget (#376).
const nugetCalled = p => { try { return !!call(p, "nuget.yml") || folded(p, "nuget").length > 0; } catch { return false; } };
const SKIPPED = new Set(["docs/PROGRESS.md"]); // (the progress file: the project's own from its first task)

// The project's own files: neither the core's copy, at the path its manifest names (core-path.mjs), nor an install's.
const ownFiles = (p, files = p.files) => { const at = copyAt(p); return files.filter(f => !f.startsWith(at) && !f.split("/").includes("node_modules")); };

// The folder of the signature check: as its calls pass it; where none calls it, or that cannot be read, the lock
// file's, `lock` (the differences say why it was not read: configs, in check-configs.mjs).
function signedIn(p, lock) {
  try { const f = packagesFolder(p); if (f !== undefined) return f; } catch (e) { if (!(e instanceof Unread)) throw e; }
  return lock && path.posix.dirname(lock);
}

// The folder of NuGet's files: Dependabot's directory where it names one, "/" being the root itself; else the
// solution's or project file's folder (`built`).
const nugetFolder = (named, built) => named ? named[1].replace(/(?<!\/)\/+$/, "") || "." : built ? path.posix.dirname(built) : ".";

// As with the workflow options, leave the project's options alone where this does not apply.
function rustKind(p, files) {
  const held = p.skipped?.length ? files.concat(ownFiles(p, p.skipped)) : files;
  const rust = rustFiles(p.root, held, p.regular);
  return rust.cargo.size || rust.pins.size || rust.gaps.size ? { rust } : {};
}

// The starter kit's options for a project set up as `p` is, its kind as its files, calls and host give it (steps.mjs reads it), and the pin its manifest names;
// `unread`, with its mend, where the host could not say whether the repository is private (`host`, as privateOf gives
// it), so no reader writes or compares a kind it guessed.
export function kind(p, host = privateOf(p.root)) {
  const pin = /^Core: \S+ at ([0-9a-f]{40}),/m.exec(p.manifest)?.[1] ?? "0".repeat(40); // (a carried core: none)
  const o = { owner: ownerOf(p.manifest) ?? "the-owner", name: /^# (.+)$/m.exec(p.read("AGENTS.md") ?? "")?.[1]?.trim() ?? path.basename(p.root) };
  // (npm and NuGet from what the project holds, a lock file or a project file of its own, as well as from its calls to
  // the core's checks: a project that lost such a call still shows as one that needs it)
  const own = ownFiles(p);
  Object.assign(o, rustKind(p, own));
  const shallowest = re => own.filter(f => re.test(f)).sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))[0];
  const lock = shallowest(/(^|\/)(?:package-lock|npm-shrinkwrap)\.json$/);
  const folder = signedIn(p, lock);
  if (folder !== undefined) o.packages = String(folder).replace(/(?<!\/)\/+$/, "") || ".";
  const built = shallowest(/\.(sln|slnx|csproj|fsproj|vbproj)$/i);
  const named = /package-ecosystem:\s*"?nuget"?[^\S\n]*\n\s*directory:\s*"?\/?([^"\n]*)"?/.exec(p.read(".github/dependabot.yml") ?? "");
  if (nugetCalled(p) || built) o.nuget = nugetFolder(named, built);
  if (host.private === true) o.private = true;
  const kinds = projectKinds(p.manifest);
  if (kinds) {
    o.kinds = kinds;
    if (kinds.has("game")) o.game = true;
  } else if (/^Floor: whole\. Modules: all\.$/m.test(p.manifest)) o.game = true;
  // (a game's previews and the versions check, from its calls to the core's preview.yml and versions.yml: what only
  // the project knows, the build its previews run after and where its versions are listed, is read from them; #1095,
  // point 6)
  Object.assign(o, calledKind(p));
  // (the tools it uses, of those the kit has own parts for, as its own files and its manifest's "Tools" table say: #2370)
  o.tools = toolsUsed({ manifest: p.manifest, files: p.files });
  return host.unread ? { o, pin, unread: host.unread } : { o, pin };
}

const oneSpace = t => t.replace(/\s+/g, " ").trim();
const pinsAsOne = t => t.replace(/@[0-9a-f]{40}(\s*#\s*v?[\w.-]+)?/g, "@<pin>");
const short = t => `${t.slice(0, 70)}${t.length > 70 ? "…" : ""}`;

// What a file holds, as the comparison reads it: of Markdown but the core's part of a rule file, its prose by paragraph, with
// the spacing made one; of a check's config (JSON), its keys, since their values are the project's to fill; of anything
// else, the core's part of a rule file (its import lines) and the hooks' settings included, its lines, each with its
// spacing and a comma after it left out. `has` asks whether a unit of another such file stands in this one; `units`
// are this one's own, a paragraph the kit leaves to the project (FILL IN) left out.
function readAs(to, text) {
  const t = text.replace(/\r\n/g, "\n");
  if (/\.md$/.test(to) && !BLOCKS.includes(to)) {
    const prose = oneSpace(pinsAsOne(t));
    const paras = t.split(/\n\s*\n/).filter(b => b.trim() && !b.includes("FILL IN")).map(b => oneSpace(pinsAsOne(b))).filter(Boolean);
    return { units: paras.map(para => ({ para })), has: u => prose.includes(u.para) };
  }
  if (/\.json$/.test(to) && to !== ".claude/settings.json") {
    let keys = null;
    try { keys = Object.keys(JSON.parse(t)); } catch { /* (read below as holding nothing) */ }
    return { units: (keys ?? []).map(key => ({ key })), has: u => !!keys?.includes(u.key), unread: keys === null };
  }
  const lines = new Set(t.split("\n").map(l => pinsAsOne(l).trim().replace(/,$/, "")));
  return { units: [...lines].filter(l => l && !l.startsWith("#") && !l.includes("FILL IN")).map(line => ({ line })), has: u => lines.has(u.line) };
}
const named = u => u.para !== undefined ? `the paragraph "${short(u.para)}"` : u.key !== undefined ? `the key "${u.key}"` : `the line "${short(u.line)}"`;

// Of the paragraphs and lines the project lacks (`lacking`) and those of an earlier kit's it still holds (`held`), each
// pair that is one reworded (#1265, point 2): of one kind, sharing at least OPENING characters of opening, each lacked
// one with the held one it shares most with, so one line says what differs where two labels, cut, read alike.
const OPENING = 30;
const textOf = u => u.para ?? u.line;
const opening = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
function reworded(lacking, held) {
  const pairs = [], free = new Set(held);
  for (const want of lacking) {
    if (textOf(want) === undefined) continue;
    const best = [...free].filter(u => (u.para === undefined) === (want.para === undefined) && textOf(u) !== undefined)
      .map(u => [u, opening(textOf(want), textOf(u))]).filter(([, n]) => n >= OPENING).sort((a, b) => b[1] - a[1])[0];
    if (best) { pairs.push([want, best[0]]); free.delete(best[0]); }
  }
  const paired = new Set(pairs.map(([w]) => w));
  return { pairs, lacks: lacking.filter(u => !paired.has(u)), left: held.filter(u => free.has(u)) };
}
// What differs between the kit's words `want` and the project's `had`: the stretch between the opening and ending they
// share, with a few whole words around it, cut to a length a line can show.
function changed(want, had) {
  const start = opening(want, had);
  let end = 0;
  while (end < want.length - start && end < had.length - start && want[want.length - 1 - end] === had[had.length - 1 - end]) end++;
  const from = start > 20 ? want.lastIndexOf(" ", start - 20) + 1 : 0, after = want.slice(want.length - end), tail = after.length > 12 ? after.slice(0, after.indexOf(" ", 12) + 1 || after.length).trimEnd() : after;
  const stretch = t => { const shown = `${t.slice(from, t.length - end)}${tail}`; return `${from > 0 ? "…" : ""}${short(shown)}${tail.length < after.length && shown.length <= 70 ? "…" : ""}`; };
  return `the starter kit writes "${stretch(want)}" where the project holds "${stretch(had)}"`;
}

// The one line of AGENTS.md and of SECURITY.md that the comparison would otherwise read nowhere, each the project's own
// words outside the core's part: the pointer to the review guidelines and to the floor's rules, by its path in the copy.
const POINTERS = { "AGENTS.md": "roles/shared/review-guidelines.md", "SECURITY.md": "floor/security.md" };

// What converge.mjs leaves as it is, and fresh.mjs says so: a rule file whose core's part cannot be told apart.
const APART = "the core's part cannot be told apart (its marks stand more than once or apart, more than one run of imports matches, or an example or comment boundary is unclear)";

// Both entry files live at the root. The pure-sync proof supplies its own lookups from the pinned tree.
export function entryPaths(p, exists = f => fs.existsSync(path.join(p.root, f)), leads = null) {
  const copy = copyAt(p), stubs = new Map();
  let map;
  const local = g => g.startsWith(copy) ? leadsFrom(g.slice(copy.length), map ??= movedMap()).map(t => copy + t) : [];
  return { there: f => exists(path.posix.normalize(f)), stub: f => stubOf(leads ?? local, ".", f, stubs) };
}

// The differences of one file the kit writes, `want`, from the project's text of it, `text`, in the core's part of a rule
// file or the whole: what it lacks of the kit's, and, of what an earlier kit wrote (`older`), what it still holds.
function ofFile(to, want, text, older, { there, stub }) {
  const block = BLOCKS.includes(to), part = t => block ? partOf(t) : t;
  const earlier = older.flatMap(k => k.filter(([f]) => f === to).map(([, then]) => then));
  if (block && locatePart(text, want, earlier, there, stub).at === "many") return [`${to}: ${APART}`];
  const have = readAs(to, part(text)), now = readAs(to, part(want));
  if (have.unread) return [`${to}: its content cannot be read as JSON`];
  const lacking = now.units.filter(u => !have.has(u));
  const seen = new Set();
  const held = earlier.flatMap(then => readAs(to, part(then)).units)
    .filter(u => !now.has(u) && have.has(u) && !seen.has(named(u)) && seen.add(named(u)));
  const { pairs, lacks, left } = reworded(lacking, held);
  return [...(lacks.length ? [`${to}: lacks ${lacks.map(named).join("; ")}`] : []),
    ...(left.length ? [`${to}: still holds ${left.map(u => `${named(u)}, which the starter kit no longer writes`).join("; ")}`] : []),
    ...pairs.map(([w, h]) => `${to}: differs in ${named(w)}: ${changed(textOf(w), textOf(h))}`)];
}

// The replacement policy determines which repair belongs with a difference.
function reportedDifferences(to, found, declared, defer) {
  if (defer) return found.map(d => `${d}. ${defer}`);
  if (!declared || !found.length) return found;
  return [`${to}: declared in the manifest's "Differences", so the sync does not write the core's part of it, which differs from the kit's (${found.map(f => f.slice(to.length + 2)).join("; ")})`];
}

// The differences between what the kit writes, `kit` ([path, text]), and the project `p`, each a line to print: what
// it lacks of the kit's, and, of what an earlier kit wrote (`older`, each a kit as `kit` is), what it still holds that
// the kit no longer writes, the wording the core has left. A rule file declared in the manifest's "Differences" is
// compared in the core's part alone, which the declaration leaves unwritten: where that has gone stale, one line says so.
export function differences(p, kit, older = []) {
  // (a check's config that a workflow names only when it runs is compared nowhere: said, so no comparison goes missing
  // unsaid)
  const out = configs(p).unread.map(why => plain(why, p.root)), paths = entryPaths(p);
  for (const [to, want, defer] of issueForms(p, kit, older).compare) {
    const declared = p.differences.some(l => l.includes(`"${to}"`));
    if (SKIPPED.has(to) || (declared && !BLOCKS.includes(to))) continue;
    const text = p.read(to);
    if (text === null) {
      if (!declared) out.push(`${to}: ${absentPolicy(to, p.skipped) ?? "missing (the starter kit writes it today)"}`);
      continue;
    }
    const pointer = `${copyAt(p)}${POINTERS[to]}`;
    if (POINTERS[to] && !declared && !text.includes(pointer)) out.push(`${to}: lacks its pointer to ${pointer} (a line of the project's own words, outside the core's part)`);
    if (!BLOCKS.includes(to) && !whole(to) && /\.md$/u.test(to)) continue;
    const found = ofFile(to, want, text, older, paths);
    out.push(...reportedDifferences(to, found, declared, defer));
  }
  return out;
}

// The mend of one line of `differences`, said once for the report here and for attached.mjs; null where the one every
// other line has stands: make it as the starter kit writes it, or declare it in the manifest's "Differences".
const WRITES = "it also rewrites or takes out every other file of the core's that differs from the kit's, workflows and settings among them, so run it in the sync's pull request, or in one of its own that asks floor rule 3's two security reviews, as what runs with power does";
export function mendOf(d) {
  const file = d.slice(0, d.indexOf(":"));
  if (/: lacks its pointer to /.test(d)) return `write the line back as the starter kit writes it, in the project's own words outside the core's part, or declare ${file} in ${MANIFEST}'s "Differences", on the owner's word${BLOCKS.includes(file) ? ", which also stops the sync writing the core's part of it" : ""}`;
  if (!BLOCKS.includes(file)) return null;
  const declared = d.includes(": declared in the manifest's \"Differences\""), apart = d.includes("the core's part cannot be told apart");
  const run = `run the copy's \`scripts/converge.mjs --write\` from the project's root, which writes ${/: missing /.test(d) ? "the file as the starter kit writes it" : "the core's part between its marks as the starter kit writes it and keeps every line outside them"} (${WRITES}); never declare the file in ${MANIFEST}'s "Differences" for it, which stops the sync writing that part`;
  return [apart && "keep one pair of the core's marks, the opening mark first and the closing mark after it, both on their own lines outside examples, or one run of the kit's imports where unmarked (including moved imports). Close any open fence or comment, repair malformed comments and start multiline comments on their own lines. Check raw HTML blocks, including wrappers. Use unindented fences outside lists for HTML examples or uncertain list continuations",
    declared && `take the declaration of ${file} out of ${MANIFEST}'s "Differences", the project's own words outside the core's part staying its own`, run].filter(Boolean).join(", then ");
}

// A file of the kit's as a project whose manifest names the copy's path holds it (#628): the kit writes the copy as core/, and
// its hooks for that path as the commands core-path.mjs gives for another; a core a library carries, which the kit does not
// write, is the manifest's own line, with the floor's own copy's line that follows it. The manifest's "Differences" is the
// project's own to fill: of it, the kit asks only the heading, not its "None.".
function asHeld(p, to, text) {
  const core = readCore(p.manifest), copy = copyAt(p);
  if (to === ".claude/settings.json" && !core.wrong) return hooksAt(atCopy(text, copy), core);
  if (SKILLS.test(to)) return skillAt(text, copy);
  // A project path such as /src/core/lib in a directory list never names the copy.
  if (to === ".github/dependabot.yml") return text.replace(/^.*$/gmu, line => line.startsWith("    directories:") ? line : atCopy(line, copy));
  if (to !== "core-manifest.md") return atCopy(text, copy);
  const own = core.form === "carried" ? /^Core: .*(?:\nFloor copy: .*)?$/m.exec(p.manifest)?.[0] : null;
  const bare = text.replace(/^## Differences\r?\n+None\.[ \t]*$/m, "## Differences");
  return atCopy(own ? bare.replace(/^Core: .*$/m, () => own) : bare, copy);
}

// The core's files beside a kit's templates (setup/template/ two folders down), as kit-files.mjs `files` takes them,
// with the modules the project's manifest leaves out (with none given, those of the manifest the kit writes); null where
// no floor stands there, as in an earlier kit's folder that holds its templates alone.
export function coreBeside(templates, manifest = null) {
  const core = coreFiles(path.resolve(templates, "..", ".."));
  return core && { ...core, ...(manifest === null ? {} : { out: leftOut(manifest) }) };
}

// What the kit of this copy would write for the project `p`; with `templates`, the folder of an earlier kit's
// templates, what that kit would have written: a template it lacks, one this kit added since, gives that file nothing;
// one whose words this kit no longer fills, and a folder with no kit, give that kit nothing. `kitOnly`: the templates'
// files alone, without the configs the kit writes beside them (converge.mjs).
// `k`: the project's kind, as `kind` reads it.
export function fresh(p, templates = path.join(HERE, TEMPLATES), { kitOnly = false, k = kind(p) } = {}) {
  const { o, pin } = k;
  const modules = MODULES.flatMap(d => fs.readdirSync(path.join(HERE, d)).filter(n => n.endsWith(".md")));
  const older = templates !== path.join(HERE, TEMPLATES);
  try {
    if (older && !fs.existsSync(templates)) return [];
    const lacking = new Set();
    const read = name => { try { return readOwn(path.join(templates, name), { root: templates }); } catch (e) { if (!older) throw e; lacking.add(name); return ""; } };
    // (each tool's file for a module read on need, from the core's files beside the templates, where they stand: the
    // copy's own, and a kit pure-sync.mjs takes from a pin with them; #1116, point 1)
    const core = coreBeside(templates, p.manifest);
    const built = files(o, pin, modules, read, core);
    const gone = new Set(FILES.filter(([t]) => lacking.has(t)).map(([, to]) => to));
    // (the choice records and the shape check's config at the paths the manifest names for them; the checks' configs
    // at the paths the project holds them, as its workflows and manifest name them: configs, in steps.mjs. One a
    // workflow names only when it runs is compared nowhere here, the other check's still are: steps.mjs reports it not
    // read)
    const at = configs(p);
    const placed = { [CHOICES]: where(p.manifest) ?? CHOICES, [SHAPE]: shapeAt(p.manifest), [KIT_CONFIGS.copies]: at.copies, [KIT_CONFIGS.audit]: at.audit };
    // (compared, the kit's words name each config where the project runs its check with it: kit-paths.mjs; an earlier
    // kit's, which tell the one process a file of the core's, and what it writes stay as written)
    const own = older || kitOnly ? (to, text) => text : ownPaths(p, at);
    const kit = built.filter(([to]) => !gone.has(to) && placed[to] !== null).map(([to, text, ...defer]) => [placed[to] ?? to, own(to, asHeld(p, to, text)), ...defer]);
    if (older || kitOnly) return kit;
    // the configs the kit writes beside its templates, by the paths the project runs its checks with, each read by its keys
    // (sizes.json's optional "skip" and "past" left out)
    const { skip, past, ...marks } = sizes({});
    const json = v => `${JSON.stringify(v, null, 2)}\n`;
    // (the licence config as the kit writes it, its "nuget" part in the NuGet check's own where that is another file, or
    // compared nowhere where the NuGet check's cannot be read)
    const { nuget, ...licence } = licences(o, () => false);
    const licenceFiles = nuget && at.nuget !== at.licences ? [[at.licences, json(licence)], [at.nuget, json({ nuget })]] : [[at.licences, json({ ...licence, ...(nuget ? { nuget } : {}) })]];
    // (and the list of what holds the project's own rules, which the kit writes with each named "none": its key alone,
    // the rules being the project's; and the versions check's config, where its call names it, by the key the check
    // reads, the entries being the project's; #1095, point 6)
    const versions = o.versions === undefined ? [] : [[o.versions, json({ entries: [] })]];
    return [...kit, [at.sizes, json(marks)], ...licenceFiles, [at.baseline, json({ windows: {} })], [shapeBaseline(p), json({ reads: Object.keys(READERS), listed: {} })], [OWN_HOLDERS, json({ holders: {} })], ...versions].filter(([to]) => to !== null);
  } catch (e) {
    if (!older) throw e;
    return [];
  }
}

export function report(found) {
  const line = d => `- ${d}${mendOf(d) ? ownMend`. Mend: ${mendOf(d)}` : ""}`;
  return found.length
    ? [`Beside a fresh start (\`core/scripts/fresh.mjs\`): ${found.length} differences from what the starter kit writes today. Each is mended as its line says where it gives a mend, and otherwise made as the starter kit writes it or declared in the manifest's "Differences", on the owner's word, by a line that quotes the file's path, or is a task the project's agents take.`, ...found.map(line)].join("\n")
    : "Beside a fresh start (`core/scripts/fresh.mjs`): no difference from what the starter kit writes today.";
}


if (started(import.meta.url)) {
  try {
    const p = project(process.cwd()), k = kind(p);
    if (k.unread) console.log(`Beside a fresh start (\`core/scripts/fresh.mjs\`): not compared, since ${k.unread}.`);
    else {
      const at = process.argv.indexOf("--older");
      const older = at < 0 ? [] : fs.readdirSync(process.argv[at + 1]).map(d => fresh(p, path.join(process.argv[at + 1], d, TEMPLATES), { k }));
      for (const line of rustAdvice(k.o.rust)) console.log(line);
      console.log(report(differences(p, fresh(p, undefined, { k }), older)));
    }
  } catch (e) {
    console.error(`FAIL: the project could not be compared (${plain(e.message)}): run it from the project's root, a git repository`);
    process.exitCode = 1;
  }
}
