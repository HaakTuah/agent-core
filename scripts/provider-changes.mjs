// Provider decisions a sync may need to revisit. Only the changed part paths are printed.
// The parts are listed in the core's offer table, which is fetched but left out of project copies.
import { MANIFEST, readCore } from "./core-path.mjs";
import { gitSync } from "./git-entry.mjs";
import { MIB } from "./own-read.mjs";
import { inBare, past } from "./releases.mjs";
import { table } from "./tools-offer.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

const OFFER = "core-changes/tools.md";
const PART = /^tools\/[a-z0-9][a-z0-9-]{0,63}\.md$/u;
const LIMITS = { maxBuffer: MIB, timeout: 10000 };

function providerParts(dir, pin, required = false) {
  const exists = inBare(dir, ["ls-tree", pin, "--", OFFER], LIMITS);
  const offer = exists ? table(inBare(dir, ["show", `${pin}:${OFFER}`], LIMITS)) : null;
  const parts = (offer?.tools ?? []).map(({ part }) => part);
  const valid = parts.filter(part => PART.test(part));
  if (required && (!valid.length || valid.length !== parts.length)) throw new Error("malformed provider offer table");
  return valid;
}

// Ignore trailing blank lines, never spaces inside commands or permission examples.
const content = (dir, pin, file) => inBare(dir, ["cat-file", "blob", `${pin}:${file}`], LIMITS).trimEnd();

export function providerChanges({ old, pin, copy }, dir) {
  if (!old || old === pin || !past(old, pin, dir)) return null;
  // Earlier sync readers call this report with the last pin even on an unchanged copy.
  const head = gitSync(["show", `HEAD:${MANIFEST}`], { ...LIMITS, encoding: "utf8", caught: true });
  if (readCore(head.stdout).pin === pin) return null;

  try {
    const parts = new Set([...providerParts(dir, old), ...providerParts(dir, pin, true)]);
    const diff = inBare(dir, ["diff", "--name-status", "-z", "--no-renames", old, pin, "--", ...parts], LIMITS).split("\0");
    const changed = [];
    for (let i = 0; i + 1 < diff.length; i += 2) {
      const status = diff[i], file = diff[i + 1];
      if (!parts.has(file) || (status === "M" && content(dir, old, file) === content(dir, pin, file))) continue;
      changed.push(file);
    }
    if (!changed.length) return null;
    const paths = changed.sort().map(file => `\`${copy}${file}\``).join(", ");
    return `Provider parts changed in this upgrade: ${paths}. Use \`${copy}tasks/roles.md\` to reassess past decisions, including rejections, where a change affects the recorded reason. Owner prohibitions still apply.`;
  } catch {
    return "Provider changes could not be compared for this upgrade. Compare the provider parts at the two core pins and use tasks/roles.md for any reassessment.";
  }
}
