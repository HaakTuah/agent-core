// A project that still has the old kit's module list. The mend takes exactly its old choices, after the earlier
// stages that place missing modules or answer a confirmation.
import { MODULE_LINES } from "../kit-files.mjs";
import { legacyManifest, read, write } from "../stage-helpers.mjs";
import { project } from "../steps.mjs";
import step, { proposal } from "../steps/880-the-kinds-of-a-project.mjs";

const FILE = "core-manifest.md";
export const keepLegacy = `- "${step.lead}" stays undone to keep the project's own module choices.`;
export default {
  asked: true, last: true,
  stage: dir => write(dir, FILE, legacyManifest(read(dir, FILE))),
  mend: dir => {
    const p = project(dir), change = proposal(p);
    if (!change) return;
    const { line } = change;
    if (!line) {
      // (the owner keeps an explicit exclusion, such as Copilot's after step 160)
      write(dir, FILE, p.manifest.replace(/^## Differences(?:\r?\n(?:\r?\n)?None\.)?/mu, `## Differences\n${keepLegacy}`));
      return;
    }
    write(dir, FILE, p.manifest.replace(MODULE_LINES, line));
  },
};
