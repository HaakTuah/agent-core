// The step of setup/sync-notes/860-a-tool-s-own-parts-only-where-the-tool-is-used.md, which steps.mjs, beside this
// folder, loads with the rest in the order of their names: done where the project holds no part of a tool's own, as a
// kit writes them (kit-tool-parts.mjs, TOOL_PARTS, and the tool's form of kit-skills.mjs), while it reads as using no such
// tool (manifest-reads.mjs, `toolsUsed`), a file its manifest's "Differences" names left out, and where its copies
// check's baseline lists no window that went with an entry file the one process took out (step-checks-tool-files.mjs,
// `partsWindows`), which the step's writer drops by the check's own --write. The one process takes out each such part
// that stands as a kit wrote it, so what is left here stands otherwise. Whether a project whose sessions run in such a
// tool, and that holds no file of its own for it, says so is read by no check: "partly".
import { SKILLS } from "../core-owned.mjs";
import { TOOL_PARTS } from "../kit-tool-parts.mjs";
import { FORMS } from "../kit-skills.mjs";
import { toolsUsed } from "../manifest-reads.mjs";
import { COST } from "../step-checks.mjs";
import { partsWindows } from "../step-checks-tool-files.mjs";
import { writePartsWindows } from "../step-writers.mjs";
import { copyAt } from "../workflow-calls.mjs";

export default { lead: "10 December 2026, a tool's own parts only where the tool is used", cost: COST.line,
  check: p => {
    const used = toolsUsed({ manifest: p.manifest, files: p.files });
    const parts = [...TOOL_PARTS.filter(part => !used.has(part.tool)).map(part => part.to),
      ...FORMS.filter(form => form.tool && !used.has(form.tool)).flatMap(form => p.files.filter(f => SKILLS.test(f) && f.startsWith(`${form.folder}/`)))];
    const left = parts.filter(f => p.files.includes(f) && !p.differences.some(l => l.includes(`"${f}"`)));
    const asks = [left.length ? `In one pull request, for each of ${left.map(f => `\`${f}\``).join(", ")}, a part of a tool's own that the project holds otherwise than a kit wrote it while nothing says it uses the tool: where it does, name the tool in a row of core-manifest.md's "Tools" table and run \`node ${copyAt(p)}scripts/converge.mjs --write\`, which writes the tool's parts as the kit does; where it does not, delete the file.` : null,
      partsWindows(p)].filter(Boolean);
    return asks.length ? asks.join(" ") : null;
  },
  write: writePartsWindows,
  partly: "whether a project whose sessions run in Kiro or Antigravity, and that holds no file of its own for the tool, names it in its manifest's \"Tools\" table is the project's own to say: nothing it holds shows it" };
