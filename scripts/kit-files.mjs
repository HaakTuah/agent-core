// What the starter kit writes (init.mjs, beside this file, runs it on a project; setup/starter-kit.md): each template
// and the file it becomes (FILES), its text filled in for the kit's options (files, fill), a game's rows of the manifest,
// a private repository's calls (oneJob, readyOnly), the checks' first configs (sizes, licences, withTool) and what a
// session reads at its start in the project it writes (READ, startOf, pulledIn). It reads and writes nothing itself: a
// template's text comes from whoever calls it, as the kit reads it from the commit the manifest pins, and the fresh
// comparison (fresh.mjs), through which the one process (converge.mjs) takes the kit's files, renders them here too.

import { RUST_TEMPLATE, rustAdvice, rustBlocks } from "./rust-updates.mjs";
import { CORE } from "./core-address.mjs";
import { MARK, converged, marked } from "./core-owned.mjs";
import { own } from "./own-mend.mjs";
import { NO_TESTS, lineOf } from "./mutation-tools.mjs";
import { onNeed, skillFiles } from "./kit-skills.mjs";
import { TOOL_PARTS } from "./kit-tool-parts.mjs";
import { kindsLine, leftOut, moduleOf } from "./reading.mjs";
import { PAGE, PARTS } from "./outline.mjs";

export const TEMPLATES = "setup/template";
export const DEPENDABOT = ".github/dependabot.yml";
// What stops the kit, with the message it prints: a template left unfilled here, an option or a project the run refuses.
export class Failure extends Error {}
export const fail = msg => { throw new Failure(msg); };

// A game's build workflow, by the name its preview.yml runs after (#1095, point 6): written into that file in double
// quotes, so its form keeps it one YAML string that no expression or quote can leave.
export const BUILD_FORM = "the name of its build workflow: at most 100 letters, digits and blanks, with . _ ( ) - where it needs them, beginning with a letter or digit";
export const BUILD = /^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,99}$/;
// The versions check's config, where the kit writes it and its versions.yml names it.
export const VERSIONS = "checks/versions.json";
export const VERSIONS_START = { about: "The versions this project pins that Dependabot cannot see, read by the core's scripts/versions.mjs from where each is written (its header gives an entry's form); the monthly versions.yml opens an enhancement issue for each one behind.", entries: [] };

// A tool's own part: written only into a project that uses the tool (#2370), as the kit's options name it by its module
// (`tools`, manifest-reads.mjs's `toolsUsed`: fresh.mjs reads it of a project, init.mjs of a new one).
const uses = tool => Object.assign(o => !!o.tools?.has(tool), { tool });
// Each template and the file it becomes, with when it is written (left out: always). One line a file, so the kit is
// read here whole: setup/starter-kit.md says only how a template is written.
export const FILES = [
  ["core-manifest.md.tmpl", "core-manifest.md"],
  ["AGENTS.md.tmpl", "AGENTS.md"],
  ["CLAUDE.md.tmpl", "CLAUDE.md"],
  // (the parts of one tool alone, a line each in kit-tool-parts.mjs: Kiro's steering and hook, Antigravity's rule)
  ...TOOL_PARTS.map(part => [part.template, part.to, uses(part.tool)]),
  ["codex-hooks.json.tmpl", ".codex/hooks.json"],
  ["SECURITY.md.tmpl", "SECURITY.md"],
  ["threat-model.md.tmpl", "docs/threat-model.md"],
  ["PROGRESS.md.tmpl", "docs/PROGRESS.md"],
  ["choices.md.tmpl", "docs/choices.md"],
  // (an empty *purpose page*, its headings outline.mjs's own, for a project that starts from an outline: #1867, point 2)
  ["purpose.md.tmpl", PAGE, o => !!o.outline],
  ["claude-settings.json.tmpl", ".claude/settings.json"],
  ["copies.json.tmpl", "checks/copies.json"],
  ["shape.json.tmpl", "checks/shape.json"],
  ["licences-audit.json.tmpl", "checks/licences-audit.json"],
  ["dependabot.yml.tmpl", DEPENDABOT],
  ["issue-bug.md.tmpl", ".github/ISSUE_TEMPLATE/bug_report.md"],
  ["issue-idea.md.tmpl", ".github/ISSUE_TEMPLATE/feature_request.md"],
  ["workflows/core.yml.tmpl", ".github/workflows/core.yml"],
  // (a private repository's checks without a secret run as steps of core.yml's one job instead: oneJob, #376)
  ["workflows/copies.yml.tmpl", ".github/workflows/copies.yml", o => !o.private],
  ["workflows/pr-description.yml.tmpl", ".github/workflows/pr-description.yml", o => !o.private],
  ["workflows/security-review.yml.tmpl", ".github/workflows/security-review.yml"],
  ["workflows/personal-terms.yml.tmpl", ".github/workflows/personal-terms.yml"],
  ["workflows/delete-merged-branches.yml.tmpl", ".github/workflows/delete-merged-branches.yml"],
  ["workflows/look.yml.tmpl", ".github/workflows/look.yml"],
  ["workflows/codeql.yml.tmpl", ".github/workflows/codeql.yml", o => !o.private],
  ["workflows/licences.yml.tmpl", ".github/workflows/licences.yml", o => !o.private],
  ["workflows/signatures.yml.tmpl", ".github/workflows/signatures.yml", o => o.packages !== undefined && !o.private],
  ["workflows/nuget.yml.tmpl", ".github/workflows/nuget.yml", o => o.nuget !== undefined && !o.private],
  ["workflows/preview.yml.tmpl", ".github/workflows/preview.yml", o => o.pages !== undefined],
  ["workflows/versions.yml.tmpl", ".github/workflows/versions.yml", o => o.versions !== undefined],
];
// What a builder's session reads at its start in a project the kit writes at any commit, as the kit's own entry files
// there name it: the files of READ that are the project's own, each file of the core its AGENTS.md and CLAUDE.md pull
// in on a line of its own, and the part for every tool but Claude beside Claude's: the reading-size check's marks. For
// the kit as it stands it is READ.
export function startOf(written) {
  return [...new Set([...READ.filter(f => !f.startsWith("core/")), ...pulledIn([written["AGENTS.md"] ?? "", written["CLAUDE.md"] ?? ""]).filter(f => f.startsWith("core/"))])];
}
// What rule files at the root pull in, from the root, and the core's file for every other tool beside Claude's part,
// which Claude reads too: the size marks' step reads it of the core's part (step-marks-start.mjs; #1272, point 4).
export function pulledIn(texts) {
  const pulled = [...texts.join("\n").matchAll(/^@([\w./-]+\.md)[ \t]*$/gmu)].map(m => m[1]), claude = pulled.find(f => f.endsWith("/claude.md"));
  return [...pulled, ...(claude ? [claude.replace(/claude\.md$/u, "other-builders.md")] : [])];
}
// The files every session reads at its start, as the AGENTS.md template of the kit as it stands imports them, and of
// the core's own (those under core/) what the core's cap counts (size.mjs).
export const READ = ["AGENTS.md", "CLAUDE.md", "docs/PROGRESS.md", "core-manifest.md", "core/floor/security.md", "core/roles/builder.md", "core/roles/shared/how-to-work.md",
  "core/roles/shared/inbox.md", "core/roles/shared/work-flow.md", "core/tools/claude.md", "core/tools/other-builders.md"];
const KB = 1024;

// The kit's own headers, for setup and the migration from an earlier pin.
export const KINDS_HEADER = /^Floor: whole\. Kinds: .*$/mu;
export const MODULE_LINES = /^Floor: whole\. Modules: .*(?:\r?\nNot taken: .*)?$/mu;
// For templates at an earlier pin, the modules a project takes, as its manifest lists them: all of them for a game, and for any other project each but
// the games' own, by name, read from the core's own folder so the list is the core's at that commit; a module's part is
// never listed, going with its module (reading.mjs, moduleOf).
export function modules(names, game) {
  return game ? "all" : names.filter(n => n !== "game-design.md" && moduleOf(n) === n).sort().map(n => `\`${n}\``).join(", ");
}

export const declined = game => game ? "" : "\nNot taken: `game-design.md` (the project is no game).";

// A template's text with its words filled in; one left unfilled is a fault of the kit, and fails.
export function fill(text, words) {
  const out = text.replace(/\{\{([a-z]+)\}\}/g, (whole, word) => words[word] ?? whole);
  const left = out.match(/\{\{[a-z]+\}\}/);
  if (left) fail(`the starter kit leaves ${left[0]} unfilled`);
  return out;
}

// A game's own rows of its manifest: the slots kinds/game/game-design.md uses, each left for the project to fill (#329).
export const GAME_ROWS = [
  ["computer players", "what the game calls its computer players, and where their logic lives"],
  ["measured players", "the computer players the measurement plays, and where they live"],
  ["what they are shown", "what the computer players are shown of the game, and where it is made"],
  ["use-against-ignore measurement", "the command that plays a feature used against it ignored, and what it prints"],
  ["where the numbers go", "where that measurement's numbers are kept"],
  ["where rules are taught", "where a player learns the rules, such as the help screen's file"],
];

// Every file the kit writes before the copy of the core, as [path, text, optional reason to defer replacement].
// The templates' files and, where `core` gives the core's own files at the same commit
// ({ list, read, out }, as kit-skills.mjs `onNeed` takes
// them; `out` the modules the project leaves out, else those the manifest written here leaves out), each tool's file for
// each module read on need (#1116, point 1), a tool's own form only where the project uses the tool. `read` gives a template's text by its name under setup/template/ (the
// program reads it from the pinned commit).
export function files(o, pin, moduleNames, read, core = null) {
  const words = { owner: o.owner, project: o.name, core: CORE, pin, npm: o.packages, nuget: o.nuget, modules: modules(moduleNames, o.game), declined: declined(o.game),
    kinds: kindsLine(o.kinds ?? new Set(o.game ? ["game"] : [])),
    games: o.game ? GAME_ROWS.map(([slot, what]) => `\n| *${slot}* | FILL IN: ${what} |`).join("") : "",
    // (the mutation tool the core's list gives the project's code and tests, read by the kit; #1107)
    mutation: lineOf(o.mutation ?? { none: NO_TESTS }),
    // (a game's build, and the versions check's config, where the project has them: #1095, point 6)
    build: o.pages === undefined ? undefined : JSON.stringify(o.pages), versions: o.versions,
    // (the *purpose page*'s headings, read from outline.mjs, which reads the page by them: one fact, one place)
    parts: PARTS.map(part => `## ${part}`).join("\n\n") };
  const written = FILES.filter(([, , when]) => !when || when(o)).map(([template, to]) => {
    let text = fill(read(template), words);
    // (Dependabot's own part for each installer the project named, after the part every project has)
    const updates = to === DEPENDABOT;
    if (updates) text += packageUpdates(words, o.rust, read);
    if (to === ".github/workflows/core.yml" && o.private) text = oneJob(text, o);
    if (READY_ONLY.includes(to) && o.private) text = readyOnly(text);
    const entry = [to, marked(to) ? `${MARK}\n${text}` : text];
    if (updates && o.rust?.gaps.size) {
      entry.push(own`${rustAdvice(o.rust).join(". ")}. Mend: review every ecosystem for missing or stale targets. Fix the Rust inputs in a full checkout, stage intended removals and rerun sync, or remove the kit mark and declare this file in core-manifest.md's "Differences" on the owner's word.`);
    }
    return entry;
  });
  if (!core) return written;
  const out = core.out ?? leftOut(written.find(([to]) => to === "core-manifest.md")?.[1]);
  return [...written, ...skillFiles(onNeed(core.list, core.read, out, fail), o.tools ?? new Set())];
}

// Git can still hold a project's own policy outside the sparse checkout.
export function absentPolicy(to, listed) {
  if (to === DEPENDABOT && listed?.includes(to)) return own`is listed by Git but unavailable. Mend: restore it in a full checkout and rerun sync`;
}

// Keep the candidate for comparisons. Only an existing kit file needs protection
// from a partial replacement. A project's own file keeps its ownership message.
export function kitChange([to, want, defer], now, ...args) {
  const result = converged(to, now, want, ...args);
  if (!defer || now === null || result.left) return result;
  const kept = result.text === undefined ? "kept" : "differs from the kit's partial result and was kept";
  return { left: `${kept}. ${defer}` };
}

function packageUpdates(words, rust, read) {
  let text = "";
  const folder = at => at === "." ? "" : at;
  if (words.npm !== undefined) text += fill(read("dependabot-npm.yml.tmpl"), { ...words, npm: folder(words.npm) });
  if (words.nuget !== undefined) text += fill(read("dependabot-nuget.yml.tmpl"), { ...words, nuget: folder(words.nuget) });
  if (rust?.cargo.size || rust?.pins.size) text += rustBlocks(rust, read(RUST_TEMPLATE), fill).join("");
  return text;
}

// A private repository's checks without a secret as steps of core.yml's one job (#376), where each job is a billed
// minute: its call given the copies check's config and marks, the description check, whose types it takes, and the
// package check, last: the signature check, for the folder of package-lock.json, in quotes since a folder named true or
// null is still a folder's name, or the NuGet check, with the licence check's config. A public repository's minutes are
// free, so it keeps a call of its own to each.
export const oneJob = (text, o) => `${text.replace(/^ {2}pull_request:(\r?\n)/m, (on, eol) => `${on}    types: [opened, edited, reopened, synchronize, ready_for_review]${eol}`)
}    with:\n      copies: checks/copies.json\n      sizes: checks/sizes.json\n      description: true\n${o.packages !== undefined ? `      signatures: ${JSON.stringify(o.packages)}\n` : ""}${
  o.nuget !== undefined ? "      nuget: checks/licences.json\n" : ""}`;

// A private repository's pull-request checks start only once a pull request is ready (#375): each of these calls also
// triggers when one is marked ready, and its job is skipped on a draft, so a push to a draft bills no job and marking
// it ready runs each once. The trigger and the condition stand together in the project's own file, so a project that
// keeps its calls as they were runs every check as before (core-changes/projects.md, "Nothing locks a project").
export const READY_ONLY = ["core.yml", "personal-terms.yml"].map(f => `.github/workflows/${f}`);
export const READY = "${{ !github.event.pull_request.draft }}";
export const readyOnly = text => text
  // (the trigger's own types, where it lists them, gain the one more; else it lists them: GitHub's three and that one)
  .replace(/^ {2}pull_request:(\r?\n)((?: {4}.*\r?\n)*)/m, (on, eol, block) => /^ {4}types: \[/m.test(block)
    ? /^ {4}types: \[[^\]\r\n]*\bready_for_review\b/m.test(block) ? on : on.replace(/^( {4}types: \[[^\]\r\n]*)\]/m, "$1, ready_for_review]")
    : `  pull_request:${eol}    types: [opened, reopened, synchronize, ready_for_review]${eol}${block}`)
  .replace(/^(jobs:\r?\n {2}[\w-]+:(\r?\n))/m, (job, _, eol) => `${job}    if: ${READY}${eol}`);

// The reading-size check's first marks: each file every session reads at about 20 KB, and the total of the project's
// own among them (the core's copy under core/ is held to the core's own cap) at what they come to today, rounded up
// to a whole KB with one to spare, so the first task has room and the mark means something; under "skip", `skip`, the
// files the kit's scripts write that only a script reads (#1247, point 2).
export function sizes(bytes, skip = []) {
  const total = Object.entries(bytes).filter(([f]) => !f.startsWith("core/")).reduce((a, [, b]) => a + b, 0);
  return { each: 20 * KB, read: Object.fromEntries(Object.keys(bytes).map(f => [f, 20 * KB])), total: (Math.ceil(total / KB) + 1) * KB, split: 50 * KB, skip, past: {} };
}

// The licence check's first config: nothing ships yet, and of npm's files only those that stand today are named,
// since the check fails on one it cannot read. A project whose packages come from NuGet gets the NuGet check's part,
// its lock files still to be named. `has`: whether a path of the project exists.
export function licences(o, has) {
  const config = { ships: [], audit: "checks/licences-audit.json", scan: { served: [], skip: [] }, ...(o.nuget === undefined ? {} : { nuget: { ships: [], tools: [] } }) };
  if (o.packages === undefined) return config;
  const at = name => o.packages === "." ? name : `${o.packages}/${name}`;
  return { lockfiles: [at("package-lock.json")].filter(has), ...config, ignoreScriptsIn: [at(".npmrc")].filter(has) };
}

// The licence check's first config with what the mutation tool needs of it: its npm config, where it stands, and the
// packages of data its lock brings under CC-BY, which floor rule 10 allows for data (#1247, point 1).
export function withTool(config, tool, there) {
  if (tool?.folder && there(`${tool.folder}/.npmrc`)) config.ignoreScriptsIn = [...(config.ignoreScriptsIn ?? []), `${tool.folder}/.npmrc`];
  if (tool?.data?.length) config.data = [...new Set([...(config.data ?? []), ...tool.data])];
  return config;
}
