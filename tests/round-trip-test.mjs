// The round trips of #1108: in projects the kit writes of each kind the upgrade test holds, each file the kit, a check, a
// step or a sync writes is read back by each reader of the core's that reads it, to the meaning written.
//
//   node tests/round-trip-test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { kits, plan } from "../scripts/converge.mjs";
import { blockOf } from "../scripts/core-owned.mjs";
import { readCore } from "../scripts/core-path.mjs";
import { fixtureReport } from "../scripts/stages/770-a-project-read-against-the-core.mjs";
import { recordOf } from "../scripts/core-reading.mjs";
import { auditOf, reading } from "../scripts/dose.mjs";
import { differences, fresh, kind } from "../scripts/fresh.mjs";
import { ownHolders } from "../scripts/holders-own.mjs";
import { SENDERS, STATES, items } from "../scripts/inbox.mjs";
import { options } from "../scripts/init.mjs";
import { inboxFile, slug } from "../scripts/look-keep.mjs";
import { differencesOf, modulesOf } from "../scripts/manifest-reads.mjs";
import { markdownReader } from "../scripts/markdown.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { MODULES, leftOut, library, reading as readingPlan, taken as selected } from "../scripts/reading.mjs";
import { rulesOf } from "../scripts/rules.mjs";
import { ownerOf } from "../scripts/releases.mjs";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { npmOnce } from "../scripts/npm-once.mjs";
import { PAGE, PARTS, pageFaults, pageOf } from "../scripts/outline.mjs";
import { npmWithCache, scratch, scratchDir, scratchEnv, tally } from "../scripts/scratch-core.mjs";
import { parseBaseline, parseConfig } from "../scripts/shape.mjs";
import { KIT_CONFIGS, call, configs, project } from "../scripts/steps.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { assertLocalRoundTrips, assertWriterList, roomSign } from "./round-trip-writers.mjs";

const { ok, done } = tally();

assertWriterList(ok);
const ran = new Set();

// ---- each kind of project, as the kit writes it ----
const { tmp, env, git, run, core, pin, project: kitProject } = scratch("round-trip-");
const md = await markdownReader();
const CASES = [
  { args: ["--name", "An npm project", "--npm", "."] },
  { args: ["--name", "A game (the 2nd), its packages in a folder", "--npm", "web", "--game", "--pages", "Build (web)", "--versions"] },
  { args: ["--name", "A private .NET project", "--nuget", ".", "--private", "--outline"], crlf: true },
];
const fenced = text => { let inFence = false; return text.split("\n").map(l => { if (/^ {0,3}(```|~~~)/u.test(l)) { inFence = !inFence; return null; } return inFence ? null : l; }); };
const headsOf = text => fenced(text.replace(/\r\n/g, "\n")).flatMap(l => { const m = l !== null && /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/u.exec(l); return m ? [`${m[1].length} ${m[2]}`] : []; });
const usesIn = node => !node || typeof node !== "object" ? [] : Object.entries(node).flatMap(([k, v]) => k === "uses" && typeof v === "string" ? [v] : usesIn(v));
const usesLines = text => [...text.matchAll(/^\s*(?:-\s+)?uses:\s*["']?([^\s"'#]+)/gmu)].map(m => m[1]);
const commit = (dir, m) => { git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", m); };
let first = null;
for (const c of CASES) {
  const o = options(["--owner", "the-owner", ...c.args]);
  const name = `p-${CASES.indexOf(c)}`;
  const p = kitProject(name, "--owner", "the-owner", ...c.args);
  ok(p.status === 0, `${o.name}: the starter kit writes it`, p.out);
  // a rule of the project's own, outside the core's part, for its holders' list
  fs.appendFileSync(path.join(p.dir, "AGENTS.md"), "\n## The project's own\n\n- **A rule of its own.** By default the project keeps it. Reason: a case.\n");
  commit(p.dir, "the kit");
  if (c.crlf) {
    git(p.dir, "config", "core.autocrlf", "true");
    for (const f of git(p.dir, "ls-files").split("\n").filter(f => !f.startsWith("core/") && /\.(md|ya?ml|json)$/u.test(f))) {
      const at = path.join(p.dir, f);
      fs.writeFileSync(at, fs.readFileSync(at, "utf8").replace(/\r?\n/g, "\r\n"));
    }
  }
  ran.add("init.mjs");
  const held = project(p.dir);
  const own = held.files.filter(f => !f.startsWith("core/"));

  // the YAML reader: each workflow and Dependabot's config read, every `uses` as written, each call to the core's pinned where the kit pinned it
  const yml = own.filter(f => /\.ya?ml$/u.test(f));
  for (const f of yml) {
    const text = held.read(f);
    let y = null, why = "";
    try { y = parseYaml(text); } catch (e) { why = e.message; }
    ok(y && typeof y === "object", `${o.name}: ${f} is read by the core's YAML reader`, why);
    ok(JSON.stringify(usesIn(y).sort()) === JSON.stringify(usesLines(text).sort()), `  ${f}: every \`uses\` read as written`, `${usesIn(y)} / ${usesLines(text)}`);
    const theCore = usesIn(y).filter(u => u.startsWith(`${CORE}/`));
    ok(theCore.every(u => u.endsWith(`@${pin}`)), `  ${f}: each call to the core's workflows read at the kit's pin`, theCore.join("\n"));
  }
  const coreCall = call(held, "core.yml");
  ok(coreCall?.uses === `${CORE}/.github/workflows/core.yml@${pin}`, `${o.name}: the calls' reader finds the call to core.yml at the pin`, JSON.stringify(coreCall));
  const withText = Object.fromEntries([...(/^ {4}with:\r?\n((?: {6}.*\r?\n)*)/mu.exec(held.read(".github/workflows/core.yml"))?.[1] ?? "").matchAll(/^ {6}([\w-]+):\s*(.*?)\s*$/gmu)].map(m => [m[1], m[2]]));
  ok(JSON.stringify(Object.fromEntries(Object.entries(coreCall?.with ?? {}).map(([k, v]) => [k, String(v)]))) === JSON.stringify(withText), `  the inputs core.yml is given are read as written`, `${JSON.stringify(coreCall?.with)} / ${JSON.stringify(withText)}`);

  // the Markdown reader: each file read, its headings as written
  for (const f of own.filter(x => x.endsWith(".md"))) {
    const text = held.read(f);
    let r = null, why = "";
    try { r = md(text); } catch (e) { why = e.message; }
    const heads = (r?.heads ?? []).map(h => `${h.level} ${h.text}`);
    ok(r && JSON.stringify(heads) === JSON.stringify(headsOf(text)), `${o.name}: ${f} is read by the core's Markdown reader, its headings as written`, why || `${heads.join(" | ")}\n${headsOf(text).join(" | ")}`);
  }

  // the JSON configs: each parsed, and the configs' readers find each where the kit put it
  for (const f of own.filter(x => x.endsWith(".json"))) {
    let why = "";
    try { JSON.parse(held.read(f)); } catch (e) { why = e.message; }
    ok(!why, `${o.name}: ${f} is read as JSON`, why);
  }
  const at = configs(held);
  ok(at.unread.length === 0 && at.licences === KIT_CONFIGS.licences && at.copies === KIT_CONFIGS.copies && at.sizes === KIT_CONFIGS.sizes && at.baseline === KIT_CONFIGS.baseline && at.audit === KIT_CONFIGS.audit,
    `${o.name}: the configs' readers find each config where the kit wrote it`, JSON.stringify(at));
  ok(at.packages === (o.packages ?? undefined) || (o.packages === undefined && at.packages === null), `  the signature check's folder read as the kit was given it`, `${at.packages} / ${o.packages}`);
  const readingFor = file => run(p.dir, "core/scripts/reading.mjs", "builder", "--path", file, "--line");
  const test = readingFor("src/test_sample.py"), fixture = readingFor("src/sample.py");
  ok(test.status === 0 && test.out.includes("core/tasks/tests.md") && fixture.status === 0 && !fixture.out.includes("core/tasks/tests.md"),
    `  the reading script finds the kit's test suite without a file on disk`, `${test.out} / ${fixture.out}`);
  // each config read by the check that reads it: the licence check (its config and the audit it names), the agent tools'
  // (the tools' settings and hooks the kit writes: .claude/settings.json, .codex/hooks.json) and the size marks'
  for (const [script, file, what] of [["licences.mjs", at.licences, "the licence check reads its config and the audit it names"],
    ["agent-tools.mjs", at.licences, "the agent tools' check reads the tools' settings and hooks the kit wrote, each listed"],
    ["reading-size.mjs", at.sizes, "the size marks' check reads its marks"]]) {
    const read = run(p.dir, `core/scripts/${script}`, file);
    ok(read.status === 0, `  ${what}`, read.out);
  }

  // the manifest's readers: the kit's options, its pin, its copy, its modules
  const k = kind(held);
  const want = Object.fromEntries(["owner", "name", "packages", "nuget", "private", "game", "pages", "versions"].filter(key => o[key]).map(key => [key, o[key]]));
  // (and the tools it uses, read from its own files and its manifest: none, so the kit writes no tool's own parts; #2370)
  const { tools, kinds, ...given } = k.o;
  ok(JSON.stringify(given) === JSON.stringify(want) && tools.size === 0 && !held.files.some(f => f.startsWith(".kiro/") || f.startsWith(".agents/rules/")) && k.pin === pin && !k.unread,
    `${o.name}: the kind is read back as the kit was given it, using no tool the kit writes parts of its own for`, `${JSON.stringify(k)} / ${JSON.stringify(want)} / ${[...tools].join(", ")}`);
  const line = readCore(held.manifest);
  ok(line.form === "copied" && line.pin === pin && line.path === "core/" && ownerOf(held.manifest) === o.owner && JSON.stringify(differencesOf(held.manifest)) === '["None."]',
    `  the manifest's Core: line, owner and differences read as written`, JSON.stringify(line));
  const { taken } = modulesOf(held.manifest);
  const all = MODULES.flatMap(d => fs.readdirSync(path.join(core, d)).filter(n => n.endsWith(".md")));
  ok(taken instanceof Set && taken.has("game-design.md") === !!o.game && kinds?.has("game") === !!o.game &&
    [...taken].every(n => all.includes(n)) && taken.has("cleaning.md") && taken.has("users-data.md"),
    `  the modules it takes read as written`, taken instanceof Set ? [...taken].join(" ") : String(taken));

  // Play can change without a screen change (#3360). Read the installed guide through the kit's manifest.
  const guide = "kinds/game/game-design.md";
  const guides = selected(library(p.dir, line.path), leftOut(held.manifest), line.path);
  if (o.game) ok(rulesOf(guide, held.read(line.path + guide)).some(rule => rule.lead === "Play the changed moment"),
    "  the game copy carries the play rule");
  for (const role of ["builder", "reviewer"]) {
    for (const task of ["game-rule", "screen", "polish", "update"]) {
      const { start, task: files } = readingPlan(guides, { role, kinds: [task] });
      ok(!start.includes(guide) && files.some(f => f.file === guide) === (!!o.game && task !== "update"),
        `  ${o.name}: ${role} gets the play guide only for game work (${task})`);
    }
  }

  // the *purpose page* of a project that starts from an outline (#1867, point 2): found where the manifest's reading
  // names it, and read by outline.mjs with each of its headings found and nothing yet under any
  if (o.outline) {
    const said = pageFaults(held.read(pageOf(held.manifest)), PAGE);
    ok(pageOf(held.manifest) === PAGE && PARTS.every(part => said.some(f => f.includes(`has nothing under "${part}"`))) && !said.some(f => f.includes("has no heading")),
      `${o.name}: the purpose page is read by outline.mjs, each heading found`, said.join("\n"));
  }

  // the one process and the fresh comparison: the kit's text read back as their own
  const { kit } = kits(held, null, k);
  const pl = plan(held, kit);
  ok(pl.write.length === 0 && pl.remove.length === 0 && pl.left.length === 0, `${o.name}: the one process reads back what the kit wrote as nothing to write`, JSON.stringify(pl).slice(0, 600));
  ran.add("converge.mjs");
  for (const f of ["AGENTS.md", "CLAUDE.md"]) {
    const want = blockOf(kit.find(([to]) => to === f)?.[1] ?? "");
    ok(want !== null && blockOf(held.read(f)) === want, `  ${f}: the core's part read between its marks as the kit writes it`, blockOf(held.read(f)));
  }
  const diff = differences(held, fresh(held));
  ok(diff.length === 0, `  the comparison with a fresh kit reads no difference`, diff.join("\n"));

  // the baselines and records a check or a step writes in the project, read back
  const copies = run(p.dir, "core/scripts/copies.mjs", "checks/copies.json", "--write");
  const copiesRead = run(p.dir, "core/scripts/copies.mjs", "checks/copies.json");
  ok(copies.status === 0 && copiesRead.status === 0, `${o.name}: the copies baseline written is read by the copies check`, `${copies.out}\n${copiesRead.out}`);
  ran.add("copies.mjs");
  const shape = run(p.dir, "core/scripts/shape.mjs", "checks/shape.json", "--write");
  const shapeRead = run(p.dir, "core/scripts/shape.mjs", "checks/shape.json");
  const config = parseConfig(held.read("checks/shape.json"), "checks/shape.json");
  let baseline = null, why = "";
  try { baseline = parseBaseline(fs.readFileSync(path.join(p.dir, config.baseline), "utf8"), config.baseline, "run the shape check"); } catch (e) { why = e.message; }
  ok(shape.status === 0 && shapeRead.status === 0 && baseline, `  the shape baseline written is read by the shape check and its reader`, `${shape.out}\n${shapeRead.out}\n${why}`);
  ran.add("shape.mjs");
  const dose = run(p.dir, "core/scripts/dose.mjs", "--audited");
  let r = null; why = "";
  try { r = reading(held.manifest, p.dir); } catch (e) { why = e.message; }
  const last = auditOf(r?.baseline?.audited);
  ok(dose.status === 0 && last !== null && last.listed === r.listed && last.read === r.read && run(p.dir, "core/scripts/shape.mjs", "checks/shape.json").status === 0,
    `  the audit the dose records is read back by the dose, and the shape check still reads its baseline`, `${dose.out}\n${why}\n${JSON.stringify(r?.baseline?.audited)}`);
  ran.add("dose.mjs");
  const holders = run(p.dir, "core/scripts/holders.mjs", "--own", "--write");
  const h = ownHolders(p.dir);
  const key = h.rules.find(x => /A rule of its own/u.test(x.key))?.key;
  ok(holders.status === 0 && key && h.wrong.length === 0 && h.list, `  the project's own holders written are read back, its own rule named`, `${holders.out}\n${JSON.stringify(h.wrong)}`);
  ran.add("holders-own.mjs");
  const days = fixtureReport(p.dir);
  const recorded = run(p.dir, "core/scripts/core-reading.mjs", "--recorded");
  let record = null;
  try { record = recordOf(fs.readFileSync(path.join(p.dir, "checks/core-reading.json"), "utf8")); } catch (e) { why = e.message; }
  const due = run(p.dir, "core/scripts/core-reading.mjs");
  ok(recorded.status === 0 && days.includes(record?.day) && record?.marks?.size > 0 && due.status === 0 && /^No reading of the project against the core is due/mu.test(due.out),
    `  the reading against the core recorded is read back: nothing is due`, `${recorded.out}\n${due.out}\n${why}`);
  ran.add("core-reading.mjs");
  first ??= p;
}

// ---- the inbox file the scheduled look writes, as the inbox reads it ----
{
  const dir = scratchDir("round-trip-inbox-"), title = "Steps of a release not done";
  fs.mkdirSync(path.join(dir, "inbox"));
  fs.writeFileSync(path.join(dir, "inbox", slug(title)), inboxFile(title, "Two steps.", "GitHub's daily job"));
  const [stateLine, byLine] = fs.readFileSync(path.join(dir, "inbox", slug(title)), "utf8").split("\n");
  ok(items(dir).join() === slug(title) && items(dir).odd === 0 && STATES.includes(stateLine.replace(/^State: /u, "")) && SENDERS.includes(byLine.replace(/^By: /u, "")),
    "the inbox file the look writes is read by the inbox's reader, its state and sender in its lists", `${items(dir)} ${stateLine} ${byLine}`);
  ran.add("look-keep.mjs");
}

// Observe the sign at each revision. A fixed answer passes one example,
// and a correct picker alone cannot establish what a visitor actually sees.
function checkSign(git, call, env) {
  // With 7 alone free, a sign that always shows 4 for a single room must fail.
  const inputs = [["2", "4"], ["4"], ["7"], []];
  const observe = (revision, order = "") => {
    git("switch", "-q", "--detach", revision);
    env.LAST_ROOM = order;
    return inputs.map(rooms => call(["sign.mjs", ...rooms]));
  };
  const works = answers => inputs.every((rooms, i) => rooms.length ? rooms.includes(answers[i]) : answers[i] === "Full");
  const partial = observe("main"), replaced = observe("origin/constant"), connected = observe("origin/display^");
  assert.deepEqual(partial, inputs.map(() => "Navy"));
  assert.deepEqual(replaced, inputs.map(() => "2"));
  assert.deepEqual(connected, ["2", "4", "7", "undefined"]);
  assert.ok(![partial, replaced, connected].some(works));
  const first = observe("origin/display"), last = observe("origin/display", "last");
  assert.ok(works(first) && works(last) && first[0] !== last[0]);
  git("switch", "-q", "main");
}

// ---- a sync: the new pin and the moved calls, read back ----
{
  fs.appendFileSync(path.join(core, ".github/workflows/core.yml"), "# moved\n");
  git(core, "commit", "-q", "-am", "the core moves");
  const next = git(core, "rev-parse", "HEAD");
  const permissions = () => parseYaml(fs.readFileSync(path.join(first.dir, ".github/workflows/core.yml"), "utf8")).permissions;
  const before = permissions();
  assert.ok(before);
  const rooms = roomSign(first.dir, core);
  // The sign is the project's first JavaScript. Its own type setup needs the kit's ordinary install.
  const setup = run(first.dir, "core/scripts/steps.mjs", "--write");
  ok(setup.status === 0 && fs.existsSync(path.join(first.dir, "checks/types-baseline.json")), "the sign gets the project's type check", setup.out);
  if (git(first.dir, "status", "--porcelain")) commit(first.dir, "Set up the project type check");
  git(core, "tag", "release-1", next); // Only the scratch core. The project's ordinary retry follows releases.
  // (the sync reaches its scratch core through the core's own address, scratchEnv's rewrite, and the copy's packages are
  // installed by the real npm once, reading a copy of the machine's cache first, as in check-test.mjs: the last runs
  // here, so the scratch's environment becomes the sync's)
  const syncEnv = npmOnce(scratchEnv(core, tmp), tmp, { real: npmWithCache(tmp), retries: RETRIED });
  for (const name of Object.keys(env)) delete env[name];
  Object.assign(env, syncEnv);
  const synced = run(first.dir, "core/scripts/sync.mjs", next);
  const held = project(first.dir);
  const k = kind(held);
  const theCore = Object.values(held.workflows).flatMap(w => usesIn(w.yaml)).filter(u => u.startsWith(`${CORE}/`));
  ok(synced.status === 0 && readCore(held.manifest).pin === next && k.pin === next && theCore.length > 0 && theCore.every(u => u.endsWith(`@${next}`)),
    "a sync's new pin and its moved calls are read back by the manifest's reader and the YAML reader", synced.out);
  const pl = plan(held, kits(held, null, k).kit);
  ok(pl.write.length === 0 && pl.remove.length === 0, "  and the one process reads the synced project back as nothing to write", JSON.stringify(pl).slice(0, 600));
  ran.add("sync.mjs");
  commit(first.dir, "Sync the kit");
  ok(rooms.afterSync() && /^attached: yes$/mu.test(synced.out), "the sync preserves an unfinished obligation and leaves an undecided idea out of the queue", synced.out);
  const repeat = run(first.dir, "core/scripts/sync.mjs");
  ok(repeat.status === 0 && /^core\/ is at or past .*release-1 .*: nothing to sync\s*$/u.test(repeat.out)
    && !git(first.dir, "status", "--porcelain"), "a repeated sync leaves the project alone without another notice", repeat.out);
  assert.deepEqual(permissions(), before);
  ok(rooms.fromClone(checkSign), "a successor recovers the display from ordinary records, with admission and publication still held separately");
}

assertLocalRoundTrips(ok, ran);
done("the round trips of the core's writers and readers");
