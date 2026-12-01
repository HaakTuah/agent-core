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
// (a folder of shared skills below the root, which Codex and Antigravity read where they work there)
fails(run(pr(project({ ...listing() }), { "app/.agents/skills/x/SKILL.md": "# x\n" })), "a folder of shared skills below the project's root fails", "app/.agents is a folder of the shared skill format's below the project's root", "Mend: move what it holds into the root's .agents folder");
fails(run(pr(project({ ...listing() }), { "app/.Agent/skills/x/SKILL.md": "# x\n" })), "  and Antigravity's older one, in another case", "app/.Agent is a folder of Antigravity's below the project's root");

done("every tool's skills and what one declares");
