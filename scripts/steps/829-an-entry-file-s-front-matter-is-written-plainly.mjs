// The step of setup/sync-notes/829-an-entry-file-s-front-matter-is-written-plainly.md, which steps.mjs, beside this
// folder, loads with the rest in the order of their names.
import { ENTRY } from "../entry-files.mjs";
import { COST } from "../step-checks.mjs";

// (what the entry-file check says of a front matter it cannot read for certain; the rest of what it fails is its own)
const UNSURE = "its front matter cannot be read for certain";

export default { lead: "28 November 2026, an entry file's front matter is written plainly", cost: COST.check,
  check: p => {
    const wrong = ENTRY.flatMap(e => {
      const text = p.read(e.file), off = text === null ? null : e.off(text);
      return off?.startsWith(UNSURE) ? [`\`${e.file}\`: ${off}`] : [];
    });
    return wrong.length ? `In one pull request, write each entry file's front matter plainly: ${wrong.join("; and ")}.` : null;
  } };
