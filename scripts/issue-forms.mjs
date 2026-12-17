// #2371. The issue picker belongs to the project as a whole. Classify from the
// same files git lists for setup and sync, without parsing (or trusting) a form.
// Last line: yes
// Done: never write a kit issue template beside a project's own templates.
import path from "node:path";
import { lf, whole } from "./core-owned.mjs";
import { ownText } from "./own-read.mjs";

const template = f => /^\.github\/ISSUE_TEMPLATE\/(?!config\.ya?ml$)[^/]+\.(?:md|ya?ml)$/iu.test(f);
export const kitForm = f => template(f) && whole(f);
export const TEMPLATE_MOST = 64 * 1024;
export const formText = (root, f) => ownText(path.join(root, f), { root, bound: TEMPLATE_MOST, linked: false });

// Only an exact rendering at its own path, apart from Git line ends, is the
// kit's. Treat an unknown version, an explicit override or unreadable text
// conservatively. In particular, never restore the other half of a custom pair.
export function issueForms({ root, files, differences = [] }, kit, older = []) {
  const project = [], matches = [];
  for (const f of files.filter(template)) {
    const text = kitForm(f) ? formText(root, f) : null;
    const same = text !== null && [kit, ...older].some(k => k.some(([to, want]) => to === f && lf(want) === lf(text)));
    if (same && !differences.some(l => l.includes(`"${f}"`))) matches.push(f);
    else project.push(f);
  }
  // Existing wording at a kit path remains visible in the comparison.
  const write = project.length ? kit.filter(([to]) => !kitForm(to)) : kit;
  const compare = project.length ? kit.filter(([to]) => !kitForm(to) || project.includes(to)) : kit;
  return { project, matches, write, compare };
}

export function reportForms({ project, matches }) {
  if (!project.length) return;
  const duplicates = matches.length ? ` Check for duplicates in a separate pull request (kit matches: ${matches.join(", ")}).` : "";
  console.log(`The project has its own issue forms. No templates written.${duplicates}`);
}
