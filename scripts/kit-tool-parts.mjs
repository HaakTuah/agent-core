// The starter kit's parts for one tool alone (#2370): each template of setup/template/, the file it becomes and the
// tool's module, by whose name the kit's options say the project uses the tool (`tools`; manifest-reads.mjs,
// `toolsUsed`). kit-files.mjs holds them among the kit's files (FILES), written only into a project that uses the
// tool; the one process knows by them a part an earlier kit wrote and takes it out of a project that uses no such tool
// (converge.mjs, `unused`); and the copies check reads the entry files among them (copies-kit.mjs), which is why they
// stand in a file of their own that imports nothing. The check can read the parts a sync took out without loading
// the renderer it needs for copies that stand. A tool's skills are its form's in kit-skills.mjs (FORMS).
export const TOOL_PARTS = [
  { template: "kiro-steering.md.tmpl", to: ".kiro/steering/core.md", tool: "kiro.md" },
  { template: "antigravity-rule.md.tmpl", to: ".agents/rules/core.md", tool: "antigravity.md" },
  { template: "kiro-hook.json.tmpl", to: ".kiro/hooks/work-saved.json", tool: "kiro.md" },
];
// Those tools, as the options of a kit rendered for a project that uses every one name them.
export const EVERY_TOOL = new Set(TOOL_PARTS.map(part => part.tool));
