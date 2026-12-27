// Tests of agent-tools.mjs on what an agent tool may read that the commit's own files do not show (#2348): the library
// that carries the core held to the one the base carried (agent-tools-library.mjs), a link in any folder that leads
// where the commit holds nothing of the project's own, and an attribute that makes a checkout differ from what git holds
// (agent-tools-unseen.mjs). Each case a made-up project in a temporary git repository, never a real one, run as
// licences.yml runs the check, and every failure read for its mend. Git and Node's own modules; the projects and their
// runs stand in scripts/agent-tools-scratch.mjs.
//
//   node tests/agent-tools-unseen-test.mjs
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { run, cli, pr, project, listing, git, link, LINKS, asserting, withHook, KIT_HOOK, script } from "../scripts/agent-tools-scratch.mjs";
import { notDone, project as stepProject, report } from "../scripts/steps.mjs";
import step from "../scripts/steps/360-an-agent-s-own-tools-listed.mjs";
import { Unwritten } from "../scripts/step-writers.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { attributesChanging, linksOut } from "../scripts/agent-tools-unseen.mjs";

const { ok, done } = tally();
const { passes, fails } = asserting(ok);

// ---- the library that carries the core ----
{
  // (a submodule's entry, put in the index as git stores one, in a commit of its own on top of `dir`'s branch, its folder
  // left empty on disk, as a checkout that brings in no submodule leaves it)
  const gitlink = (dir, at, id = git(dir, "rev-parse", "HEAD")) => { fs.mkdirSync(path.join(dir, at), { recursive: true }); git(dir, "update-index", "--add", "--cacheinfo", `160000,${id},${at}`); git(dir, "commit", "-q", "-m", `a submodule at ${at}`); };
  const modules = (...entries) => entries.map(([at, url]) => `[submodule "${at}"]\n\tpath = ${at}\n\turl = ${url}\n`).join("");
  const carried = at => `Core: ${CORE}, carried by ${at}/ under ${at}/core/ (never edited here).\n`;
  const ADDRESS = "https://example.invalid/owner/library.git", OTHER = "https://example.invalid/someone/library.git";
  const carrying = (extra = {}) => { const dir = project({ ...listing(), "core-manifest.md": carried("lib"), ".gitmodules": modules(["lib", ADDRESS]), ...extra }); gitlink(dir, "lib"); return dir; };
  // (the pull request: `files` changed and `links` put in as submodules, on a branch merged as GitHub's checkout has it)
  const prWith = (dir, files, links = []) => { git(dir, "checkout", "-q", "-B", "change"); for (const [at, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, at), text); git(dir, "add", "-A"); git(dir, "commit", "-q", "-m", "change"); for (const at of links) gitlink(dir, at); git(dir, "checkout", "-q", "main"); git(dir, "merge", "-q", "--no-ff", "-m", "merge", "change"); return dir; };
  const UNREAD = "not read: lib is the submodule that carries the core", NAMED = "is the submodule the manifest names as carrying the core";

  const kept = run(prWith(carrying(), { "README.md": "a change of its own\n" }));
  ok(kept.status === 0 && kept.out.includes(UNREAD), "the library the base carried, at the same path and address, is said not read, never failed", kept.out);
  fails(run(prWith(carrying(), { ".gitmodules": modules(["lib", OTHER]) })), "one whose address the pull request changes fails", `lib ${NAMED}`, "Mend: carry the core from the library at the path and the address the base names");
  fails(run(prWith(carrying(), { "core-manifest.md": carried("lib2"), ".gitmodules": modules(["lib", ADDRESS], ["lib2", ADDRESS]) }, ["lib2"])), "and so does a new submodule the manifest is rewritten to name", `lib2 ${NAMED}`);
  fails(run(prWith(carrying(), { "core-manifest.md": "# a manifest that names no library\n" })), "a library the manifest stops naming is a submodule as any other", "lib is a submodule, whose files this check reads none of");
  fails(run(prWith(carrying(), { "core-manifest.md": carried("Lib") })), "and so is one the manifest names in another case", "lib is a submodule, whose files this check reads none of");
  // (a project's move to a carried core: the base carried it from no library, so the library the pull request adds is
  // read as the one it carries)
  const moving = project({ ...listing() });
  const moved = run(prWith(moving, { "core-manifest.md": carried("lib"), ".gitmodules": modules(["lib", ADDRESS]) }, ["lib"]));
  ok(moved.status === 0 && moved.out.includes(UNREAD) && moved.out.includes("taken on this pull request's own word") && !moved.out.includes(ADDRESS), "a library added where the base carried the core from none is said not read, taken on the pull request's word, never failed, its address not printed", moved.out);
  ok(!kept.out.includes("own word"), "while one the base carried is not said to be taken on the pull request's word", kept.out);
  // (in the core's own repository, which carries no core, a manifest naming a library leaves nothing out)
  const own = carrying({ "scripts/core-path.mjs": "// the core's own\n" });
  fails(run(prWith(own, { "README.md": "a change of its own\n" }), "--core"), "in the core's own repository the library a manifest names is a submodule as any other", "lib is a submodule, whose files this check reads none of");
}

// ---- a link in any folder that leads where the commit holds nothing of the project's own ----
if (LINKS) {
  const SAYS = "is a link that leads where this commit holds no file or folder of the project's own";
  const base = () => project({ ...listing(), "docs/guide.md": "# guide\n", "README.md": "# readme\n" });
  for (const [to, what] of [["../node_modules/pkg", "to what an install fills"], ["/etc", "to a whole path"], ["../../elsewhere", "out of the checkout"], ["missing/../../README.md", "past a folder the commit does not hold"], ["missing/../..", "to the root past a folder the commit does not hold"]])
    fails(run(pr(base(), { "docs/vendor": link(to) })), `a link at an ordinary folder that leads ${what} fails`, `"docs/vendor" ${SAYS}`, "Mend: point it at a file or folder the project commits");
  passes(run(pr(base(), { "docs/readme.md": link("../README.md"), "docs/here": link("."), "docs/up": link("..") })), "a link to a file or folder the commit holds passes, read where that stands");
  fails(run(pr(base(), { "docs/way": link("../README.md"), "docs/past": link("way/x") })), "and one whose way passes another link fails", `"docs/past" ${SAYS}`);
  const held = project({ ...listing(), "docs/vendor": link("../node_modules/pkg") });
  const heldRun = run(pr(held, { "README.md": "a change of its own\n" }));
  ok(heldRun.status === 0 && heldRun.out.includes(`"docs/vendor" ${SAYS}`), "one the base held, the same link to the same text, is noted, not failed", heldRun.out);
  fails(run(pr(held, { "docs/vendor": link("../node_modules/other") })), "but not once the pull request changes where it leads", `"docs/vendor" ${SAYS}`);
  // (a link whose text is longer than any file system follows, written as git stores one, is read at once as leading
  // nowhere the commit holds, and the attributes after it)
  const long = project({ ...listing() }), file = path.join(long, "long.txt");
  fs.writeFileSync(file, "a/".repeat(300000));
  const text = git(long, "hash-object", "-w", file);
  fs.rmSync(file);
  git(long, "update-index", "--add", "--cacheinfo", `120000,${text},vendored/AGENTS.md`);
  const commit = git(long, "commit-tree", git(long, "write-tree"), "-p", "HEAD", "-m", "a link too long to follow");
  ok(linksOut(long, commit).length === 1 && attributesChanging(long, commit).length === 0, "and one too long for any file system to follow is read at once as leading nowhere");
  // (one whose text steps down and back up as many times, read at once as well, whatever its steps would cost)
  const stored = (at, linkText, from) => {
    fs.writeFileSync(file, linkText);
    const blob = git(long, "hash-object", "-w", file);
    fs.rmSync(file);
    git(long, "read-tree", from);
    git(long, "update-index", "--add", "--cacheinfo", `120000,${blob},${at}`);
    return git(long, "commit-tree", git(long, "write-tree"), "-p", from, "-m", "a link");
  };
  const deep = stored("vendored/AGENTS.md", `${"a/".repeat(40000)}${"../".repeat(40000)}README.md`, "HEAD");
  ok(linksOut(long, deep).length === 1 && attributesChanging(long, deep).length === 0, "and one whose text steps down and back up as often is read at once too");
  const over = stored("far", `${"./".repeat(2050)}checks/licences.json`, "HEAD"), under = stored("far", "./checks/licences.json", "HEAD");
  ok(linksOut(long, over).length === 1 && linksOut(long, under).length === 0, "a text past Linux's bound for a link leads nowhere, though it names a file the commit holds");
}

// ---- an attribute that makes a checkout differ from what git holds ----
{
  const SAYS = "which an agent tool or this check reads, has the attribute";
  const agent = { ".claude/agents/review.md": "---\nname: review\n---\n# review\n" };
  fails(run(pr(project({ ...listing(), ...agent }), { ".gitattributes": ".claude/agents/*.md filter=lfs diff=lfs merge=lfs -text\n" })), "a filter on a file a tool reads fails", `".claude/agents/review.md", ${SAYS} filter (lfs)`, "Mend: take that attribute off the file");
  fails(run(pr(project({ ...listing(), "web/CLAUDE.md": "# web\n" }), { ".gitattributes": "*.md working-tree-encoding=ISO-8859-1\n" })), "and so does a working-tree encoding on an entry file in any folder", `"web/CLAUDE.md", ${SAYS} working-tree-encoding (ISO-8859-1)`);
  for (const name of ["AGENTS.override.md", "CLAUDE.local.md", "REVIEW.md"])
    fails(run(pr(project({ ...listing(), [`web/${name}`]: "# web\n" }), { ".gitattributes": "*.md filter=lfs\n" })), `and on ${name}, which a tool reads too, in any folder`, `"web/${name}", ${SAYS} filter (lfs)`);
  for (const at of [".kiro/steering/core.md", ".kiro/agents/a.md", ".agents/rules/core.md", ".agent/rules/core.md", ".github/copilot-instructions.md", "web/.kiro/steering/web.md"])
    fails(run(pr(project({ ...listing(), [at]: "# rules\n" }), { ".gitattributes": "*.md filter=lfs\n" })), `and on ${at}, in a folder a tool takes its instructions from`, `"${at}", ${SAYS} filter (lfs)`);
  fails(run(pr(project({ ...listing(), ...agent, ".gitattributes": "*.png filter=lfs\n" }), { ".claude/agents/.gitattributes": "* filter=anything\n" })), "a folder's own .gitattributes counts too", `".claude/agents/review.md", ${SAYS} filter (anything)`);
  passes(run(pr(project({ ...listing(), ...agent }), { ".gitattributes": "*.png filter=lfs\n*.md text eol=lf\n.claude/** -filter\n" })), "one on files no tool reads, line ends and an attribute taken off pass");
  if (LINKS) {
    // (a file a tool reads through a link, in a folder or at the root, through one link or two, is held as the file it
    // reads; one only a folder link leads to, under a name no tool reads, is not)
    const notes = () => project({ ...listing(), "docs/notes.md": "# notes\n", "docs/sub/notes.md": "# notes\n" });
    for (const [links, where] of [[{ "web/AGENTS.md": link("../docs/notes.md") }, "in a folder"], [{ "CLAUDE.md": link("docs/notes.md") }, "at the root"], [{ "web/AGENTS.md": link("../docs/way.md"), "docs/way.md": link("notes.md") }, "past a second link"]])
      fails(run(pr(notes(), { ...links, ".gitattributes": "docs/*.md filter=lfs\n" })), `a filter on the file a tool reads through a link ${where} fails`, `"docs/notes.md", ${SAYS} filter (lfs)`);
    passes(run(pr(notes(), { "web": link("docs/sub"), ".gitattributes": "docs/**/*.md filter=lfs\n" })), "a filter on a file only a folder link leads to, under a name no tool reads, passes");
    fails(run(pr(notes(), { "web/CLAUDE.md": "# web\n@rules.md\n", "web/rules.md": "See @../docs/way.md.\n", "docs/way.md": link("notes.md"), ".gitattributes": "docs/*.md filter=lfs\n" })), "and so does one an import of an import leads to, past a link", `"docs/notes.md", ${SAYS} filter (lfs)`);
  }
  // (a file a tool takes its instructions from as an import of one it reads, "@" and its path from that file's folder,
  // is held as the file it reads; an "@" that names no file of the commit, or one no instruction file imports, is not)
  fails(run(pr(project({ ...listing(), "docs/rules.md": "# rules\n" }), { "CLAUDE.md": "# project\n@docs/rules.md\n", ".gitattributes": "docs/*.md filter=lfs\n" })), "a filter on a file an instruction file imports fails", `"docs/rules.md", ${SAYS} filter (lfs)`);
  passes(run(pr(project({ ...listing(), "docs/rules.md": "# rules\n" }), { "CLAUDE.md": "# project, by someone@example.invalid, @missing.md\n", "docs/other.md": "@rules.md\n", ".gitattributes": "docs/*.md filter=lfs\n" })), "and one no instruction file imports passes");
  fails(run(pr(project({ ...listing(), "docs/x.md": "# x\n" }), { ".kiro/steering/core.md": "#[[file:docs/x.md]]\n", ".gitattributes": "docs/*.md filter=lfs\n" })), "and one Kiro's steering file imports, from the root", `"docs/x.md", ${SAYS} filter (lfs)`);
  fails(run(pr(project({ ...listing(), "docs/x.md": "# x\n" }), { ".kiro/steering/core.md": "#[[file:docs/x.md:1-5]]\n", ".gitattributes": "docs/*.md filter=lfs\n" })), "or part of it, by a line range", `"docs/x.md", ${SAYS} filter (lfs)`);
  fails(run(pr(project({ ...listing(), "docs/x.md": "# x\n" }), { ".agents/rules/core.md": "@[x](../../docs/x.md)\n", ".gitattributes": "docs/*.md filter=lfs\n" })), "and one Antigravity's rule file imports, from its folder", `"docs/x.md", ${SAYS} filter (lfs)`);
  fails(run(pr(project({ ...listing(), ...agent }), { ".gitattributes": ".claude/agents/*.md ident\n" })), "an ident on a file a tool reads fails too", `".claude/agents/review.md", ${SAYS} ident (set)`);
  const held = project({ ...listing(), ...agent, ".gitattributes": ".claude/agents/*.md filter=lfs\n" });
  const heldRun = run(pr(held, { "README.md": "a change of its own\n" }));
  ok(heldRun.status === 0 && heldRun.out.includes(SAYS), "one the base held, on the same file as it stood, is noted, not failed", heldRun.out);
  fails(run(pr(held, { ".claude/agents/review.md": "---\nname: review\n---\n# review, changed\n" })), "but not once the pull request changes that file", SAYS);
  // (a file the check read is held whatever folder it stands in, by the set the project's reader keeps, not by a list of
  // the tools' places)
  const away = project({ ...listing(), "docs/notes.md": "# notes\n", ".gitattributes": "docs/*.md filter=lfs\n" });
  const found = set => attributesChanging(away, "HEAD", set).map(([problem]) => problem);
  ok(found(new Set(["docs/notes.md"])).some(p => p.includes(`"docs/notes.md", ${SAYS} filter (lfs)`)) && !found(new Set()).length, "a file the check read, in a folder no tool reads, is held too, and not one it did not read", found(new Set(["docs/notes.md"])).join("\n"));
}

// Step 360 also reads the committed imports, independently of the command.
{
  const files = { ...listing(), "docs/rules.md": "# rules\n", "CLAUDE.md": "@docs/rules.md\n".padEnd(65537, "x") };
  const dir = project(files);
  const missed = () => notDone(dir, [step]);
  ok(!missed().length, "a verified import leaves the tool list complete");
  pr(dir, { ".gitattributes": "docs/*.md ident\n" });
  const withLimit = check => {
    const previous = process.env.GIT_OBJECTS_TEXT_MAX;
    try { check(() => { process.env.GIT_OBJECTS_TEXT_MAX = "65536"; }); }
    finally {
      if (previous === undefined) delete process.env.GIT_OBJECTS_TEXT_MAX;
      else process.env.GIT_OBJECTS_TEXT_MAX = previous;
    }
  };
  withLimit(limit => {
    limit();
    const pending = missed(), message = report(pending);
    ok(pending.length === 1 && pending[0].unread && message.includes("CLAUDE.md") && message.includes("Mend: restore"),
      "the sync step gives the repair when it cannot verify an import", message);
    fails(cli(dir), "the command refuses both incomplete inventories", '"CLAUDE.md" at "HEAD"', '"CLAUDE.md" at "HEAD^1"');
  });
  const retry = missed();
  ok(retry[0]?.mend.includes("docs/rules.md") && retry[0].mend.includes("ident"),
    "on retry the step checks the imported file's attribute", JSON.stringify(retry));
  pr(dir, { ".gitattributes": null });
  ok(!missed().length, "the same step reads done after the repair");

  for (const when of ["initial", "committed"]) {
    const settings = ".claude/settings.json", hook = project({ ...files, ...script, [settings]: withHook(KIT_HOOK) });
    const config = () => fs.readFileSync(path.join(hook, "checks/licences.json"), "utf8"), before = config();
    // A busy settings file requires a second reading, from HEAD.
    let why = "";
    withLimit(limit => {
      if (when === "initial") limit();
      const busy = { has(at) { if (at === settings) limit(); return at === settings; } };
      try { step.write(stepProject(hook), busy); }
      catch (e) { if (!(e instanceof Unwritten)) throw e; why = e.message; }
    });
    ok(why.includes("CLAUDE.md") && why.includes("Mend: restore") && config() === before,
      `the writer leaves the list untouched after an incomplete ${when} reading`, why || config());
    const wrote = step.write(stepProject(hook), new Set([settings]));
    ok(wrote.includes("checks/licences.json") && !notDone(hook, [step]).length, `the ${when} reading recovers and lists the committed hook`);
  }
}

done("what an agent tool may read that the commit's own files do not show");
