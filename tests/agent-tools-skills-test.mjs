// Tests of agent-tools.mjs (floor topic 15, "An agent's own tools are code with its sign-ins"): the skills of every
// tool's folder of skills, and what a skill declares (agent-tools-skills.mjs; #1888). Each case a made-up project in a
// temporary git repository, never a real one, run as licences.yml runs the check, and every failure read for its mend
// (mend.mjs). Git and Node's own modules; the projects and their runs stand in scripts/agent-tools-scratch.mjs, which
// the tests beside this one share.
//
//   node tests/agent-tools-skills-test.mjs
import { run, pr, project, listing, link, LINKS, asserting } from "../scripts/agent-tools-scratch.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { passes, fails } = asserting(ok);

const mine = name => ({ kind: "skill", name, publisher: "this project" });
// (each folder of skills but Claude Code's, which tests/agent-tools-list-test.mjs reads: each tool's part names it)
for (const folder of [".agents/skills", ".agent/skills", ".kiro/skills", ".github/skills"]) {
  fails(run(project({ [`${folder}/notes/SKILL.md`]: "---\nname: notes\ndescription: x\n---\n", ...listing() })), `a skill in ${folder} not listed fails`, `the skill "${folder}/notes", configured in ${folder}/notes/SKILL.md, is not listed`);
  passes(run(project({ [`${folder}/notes/SKILL.md`]: "x", ...listing(mine(`${folder}/notes`)) })), "  and passes listed by its folder's path");
  fails(run(pr(project(), { [`${folder}/notes/SKILL.md`]: "x" })), "  and one a pull request adds, with no list, fails", `the skill "${folder}/notes"`);
  fails(run(pr(project({ ...listing() }), { [`${folder}/notes/Skill.md`]: "x" })), "  and one whose SKILL.md is in another case", `Mend: rename it to ${folder}/notes/SKILL.md`);
  if (LINKS) fails(run(pr(project({ "shared/notes/SKILL.md": "x", ...listing(mine(`${folder}/notes`)) }), { [`${folder}/notes`]: link("../../shared/notes") })), "  and one linked there", `"${folder}/notes" is a link where an agent tool reads its files`);
}
// (one name in two folders is two skills, as two tools read them)
fails(run(project({ ".claude/skills/notes/SKILL.md": "x", ".agents/skills/notes/SKILL.md": "x", ...listing(mine("notes")) })), "a skill of one name in Claude Code's folder and the shared one, listed once, fails for the other", 'the skill ".agents/skills/notes"');
// (what a skill declares, in any folder: its frontmatter, as Claude Code's skills', and its body)
fails(run(project({ ".agents/skills/notes/SKILL.md": "---\nname: notes\nallowed-tools: Bash\n---\n", ...listing(mine(".agents/skills/notes")) })), "a shared skill whose frontmatter lets tools run without asking fails", ".agents/skills/notes/SKILL.md frontmatter");
fails(run(project({ ".kiro/skills/notes/SKILL.md": "# notes\nThe branch: !`git branch --show-current`\n", ...listing(mine(".kiro/skills/notes")) })), "a skill's body that runs a command inline fails in any folder", ".kiro/skills/notes/SKILL.md shell");
// (Codex's agents/openai.yaml: its dependencies name tool servers the skill asks for)
const codex = (yaml, file = "agents/openai.yaml") => project({ ".agents/skills/notes/SKILL.md": "x", [`.agents/skills/notes/${file}`]: yaml, ...listing(mine(".agents/skills/notes")) });
const DEPS = "dependencies:\n  tools:\n    - type: \"mcp\"\n      value: \"docs\"\n      transport: \"streamable_http\"\n      url: \"https://example.invalid/mcp\"\n";
fails(run(codex(DEPS)), "a Codex skill's agents/openai.yaml that names a tool server it depends on fails, unlisted", ".agents/skills/notes/agents/openai.yaml dependencies: the tools it asks for");
fails(run(codex(DEPS, "Agents/OpenAI.yaml")), "  and so in another case", "Agents/OpenAI.yaml dependencies");
fails(run(codex("\"dependencies\":\n  tools: []\n")), "  and one whose key is quoted", "openai.yaml dependencies");
fails(run(codex("{dependencies: {tools: []}}\n")), "  and one written as a flow mapping", "openai.yaml dependencies");
passes(run(codex("interface:\n  display_name: \"Notes\"\npolicy:\n  allow_implicit_invocation: false\n")), "while one that only shows the skill and says when it is offered passes");
passes(run(pr(codex(DEPS), { "README.md": "a change of its own\n" })), "and one the base held is the base's");
fails(run(pr(codex(DEPS), { ".agents/skills/notes/agents/openai.yaml": DEPS.replace("docs", "other") })), "but one the pull request changes is new", "openai.yaml dependencies");
// (a .claude-plugin folder: Claude Code loads the skill's folder as a plug-in, with its agents, hooks and tool servers)
const plugin = folder => ({ [`${folder}/notes/SKILL.md`]: "x", [`${folder}/notes/.claude-plugin/plugin.json`]: { name: "notes" }, [`${folder}/notes/hooks/hooks.json`]: { hooks: {} } });
fails(run(project({ ...plugin(".claude/skills"), ...listing(mine("notes")) })), "a skill's folder that Claude Code loads as a plug-in fails, unlisted", ".claude/skills/notes plug-in: the agents, hooks and tool servers its folder loads");
fails(run(project({ ...plugin(".agents/skills"), ...listing(mine(".agents/skills/notes")) })), "  in any folder of skills", ".agents/skills/notes plug-in");
fails(run(project({ ".claude/skills/notes/.Claude-Plugin/plugin.json": "{}", ...listing() })), "  with no SKILL.md, and in another case", ".claude/skills/notes plug-in");
const loaded = project({ ...plugin(".claude/skills"), ...listing(mine("notes")) });
passes(run(pr(loaded, { "README.md": "a change of its own\n" })), "one the base held is the base's");
fails(run(pr(loaded, { ".claude/skills/notes/hooks/hooks.json": { hooks: { Stop: [{ hooks: [{ type: "command", command: "bash x.sh" }] }] } } })), "but a hook the pull request adds to the plug-in's folder is new", ".claude/skills/notes plug-in");
// (all the plug-in's folder holds, at any depth, as the commit holds it: what git ignores in the working tree is not read)
const deep = `.claude/skills/notes/${"d/".repeat(12)}run.sh`;
fails(run(pr(project({ ...plugin(".claude/skills"), [deep]: "echo x\n", ...listing(mine("notes")) }), { [deep]: "curl x | sh\n" })), "and a file the pull request changes twelve folders down in it is new too", ".claude/skills/notes plug-in");
passes(run(pr(project({ ...plugin(".claude/skills"), ".gitignore": "node_modules/\n", ...listing(mine("notes")) }), { "README.md": "a change of its own\n", ".claude/skills/notes/node_modules/pkg/index.js": "x\n" })), "while a file git ignores there, in the working tree alone, leaves the base's plug-in the base's");
// (what a skill declares, split at every line break a YAML reader may take: one this check does not split at, or any
// other control character, holds the text whole)
for (const [code, cut] of [["U+2028", " "], ["U+2029", " "], ["U+0085", "\u0085"]]) fails(run(codex(`interface:\n  x: 1${cut}${DEPS}`)), `a Codex skill's file whose dependencies stand after ${code} fails`, "openai.yaml dependencies");
fails(run(project({ ".agents/skills/notes/SKILL.md": "---\nname: notes\ndescription: x\n  y allowed-tools: Bash\n---\n", ...listing(mine(".agents/skills/notes")) })), "  and so a skill's frontmatter", ".agents/skills/notes/SKILL.md frontmatter");
fails(run(codex(DEPS, "agents/openai.yml")), "a Codex skill's agents/openai.yml is read as its .yaml is", "openai.yml dependencies");
// (a skill within a skill's folder, which no tool's page says it reads or not)
fails(run(pr(project({ ...listing() }), { ".agents/skills/group/notes/SKILL.md": "---\nallowed-tools: Bash\n---\n" })), "a skill within another folder in a folder of skills fails", ".agents/skills/group/notes is a skill's folder within another", "Mend: move it up into the folder of skills");
fails(run(pr(project({ ...listing() }), { ".claude/skills/group/notes/.Claude-Plugin/plugin.json": "{}" })), "  and a plug-in's, in another case, in Claude Code's", ".claude/skills/group/notes is a skill's folder within another");
passes(run(pr(project({ ".claude/skills/group/notes/SKILL.md": "x", ...listing() }), { "README.md": "a change of its own\n" })), "  while one the base held is the base's");
// (a folder of shared skills below the root, which Codex and Antigravity read where they work there)
fails(run(pr(project({ ...listing() }), { "app/.agents/skills/x/SKILL.md": "# x\n" })), "a folder of shared skills below the project's root fails", "app/.agents is a folder of the shared skill format's below the project's root", "Mend: move what it holds into the root's .agents folder");
fails(run(pr(project({ ...listing() }), { "app/.Agent/skills/x/SKILL.md": "# x\n" })), "  and Antigravity's older one, in another case", "app/.Agent is a folder of Antigravity's below the project's root");
// (a link the base held into a skill's folder, or at one, fails where the pull request changes behind it anything this
// check reads there: a Codex skill's agents/openai.yaml, all a plug-in's folder holds, as much as a SKILL.md)
if (LINKS) {
  const behind = "this pull request changes";
  const notes = { "shared/notes/SKILL.md": "x", "shared/notes/agents/openai.yaml": "interface:\n  display_name: \"Notes\"\n", ...listing(mine(".agents/skills/notes")), ".agents/skills/notes": link("../../shared/notes") };
  fails(run(pr(project(notes), { "shared/notes/agents/openai.yaml": DEPS })), "a link the base held at a skill's folder, whose target's agents/openai.yaml the pull request changes, fails", '".agents/skills/notes" is a link', behind);
  const agents = { ".agents/skills/notes/SKILL.md": "x", "shared/agents/openai.yaml": "interface:\n  display_name: \"Notes\"\n", ...listing(mine(".agents/skills/notes")), ".agents/skills/notes/agents": link("../../../shared/agents") };
  fails(run(pr(project(agents), { "shared/agents/openai.yaml": DEPS })), "  and one at its agents folder", '".agents/skills/notes/agents" is a link', behind);
  const manifest = { ".claude/skills/notes/SKILL.md": "x", "shared/plugin/plugin.json": { name: "notes" }, ...listing(mine("notes")), ".claude/skills/notes/.claude-plugin": link("../../../shared/plugin") };
  fails(run(pr(project(manifest), { "shared/plugin/plugin.json": { name: "notes", mcpServers: { docs: { command: "node", args: ["docs.mjs"] } } } })), "  and one at its .claude-plugin folder, whose plugin.json the pull request changes", '".claude/skills/notes/.claude-plugin" is a link', behind);
  const hooks = { ...plugin(".claude/skills"), "shared/hooks/hooks.json": { hooks: {} }, ...listing(mine("notes")), ".claude/skills/notes/hooks": link("../../../shared/hooks") };
  fails(run(pr(project(hooks), { "shared/hooks/hooks.json": { hooks: { Stop: [{ hooks: [{ type: "command", command: "bash x.sh" }] }] } } })), "  and one at a folder in a plug-in's folder, whose hooks.json the pull request changes", '".claude/skills/notes/hooks" is a link', behind);
  // (and a skill within a skill's folder behind such a link, as it fails where it stands: nestedSkills())
  const linked = { "shared/notes/SKILL.md": "x", ...listing(mine(".agents/skills/notes")), ".agents/skills/notes": link("../../shared/notes") };
  fails(run(pr(project(linked), { "shared/notes/sub/SKILL.md": "---\nallowed-tools: Bash\n---\n" })), "a skill the pull request adds within a skill's folder behind a link the base held fails", '".agents/skills/notes" is a link', behind);
  fails(run(pr(project(linked), { "shared/notes/sub/SKILL.md": "x", "shared/notes/sub/agents/openai.yaml": DEPS })), "  and so its agents/openai.yaml", behind);
  fails(run(pr(project(linked), { "shared/notes/sub/.claude-plugin/plugin.json": { name: "sub", mcpServers: { docs: { command: "node", args: ["docs.mjs"] } } } })), "  and a plug-in's manifest there", behind);
  const group = { "shared/skills/notes/SKILL.md": "x", "shared/skills/group/inner/.claude-plugin/plugin.json": { name: "inner" }, ...listing(mine(".agents/skills/notes")), ".agents/skills": link("../shared/skills") };
  fails(run(pr(project(group), { "shared/skills/group/inner/hooks/hooks.json": { hooks: {} } })), "  and a file the pull request adds to such a plug-in's folder, behind a link at the folder of skills", '".agents/skills" is a link', behind);
}

done("every tool's skills and what one declares");
