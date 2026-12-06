// The step of setup/sync-notes/070-a-slimmer-copy.md, which steps.mjs, beside this folder, loads with the rest in the order
// of their names.
import { coreText } from "../own-read.mjs";
import { COST } from "../step-checks.mjs";

export default {
  lead: "12 November 2026, a slimmer copy",
  cost: COST.line,
  check: (p) => {
    const want = /^Paths: .*$/m.exec(coreText("setup/template/core-manifest.md.tmpl"))?.[0];
    // (the folders the line gained or lost later are their own entries' to ask: 16 November 2026)
    return want && /^Paths:.*\breports\//mu.test(p.manifest)
      ? `The manifest's "Paths:" line reads, whole: ${want}`
      : null;
  },
};
