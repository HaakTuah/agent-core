// The starter takes just the two type steps. It owns neither a config nor a baseline the project held,
// even if ignored or deleted. Only a newly written pair may be staged with the kit.
import fs from "node:fs";
import path from "node:path";
import { ownFiles } from "./own-files.mjs";
import { held } from "./step-writers.mjs";
import { plain } from "./step-checks.mjs";
import types, { TYPESCRIPT } from "./steps/832-the-project-s-own-code-has-its-types-checked.mjs";
import python, { PYTHON_STEP } from "./steps/833-the-project-s-own-python-has-its-types-checked.mjs";

const languages = [{ step: types, ...TYPESCRIPT }, { step: python, ...PYTHON_STEP }];
export const TYPE_FILES = languages.flatMap(l => [l.config, l.baseline]);

export function firstTypes(root, files) {
  // An earlier pin has no kit writer. Its own verdict says what it needs.
  if (!fs.existsSync(path.join(root, "core/scripts/kit-types.mjs")) || !languages.some(l => files.some(f => l.code.test(f)))) return [];
  const { listed, read } = ownFiles(root), busy = held(root);
  const p = { root, files: listed, read, manifest: read("core-manifest.md"), copyPath: "core/" };
  const made = [];
  for (const { step, config, baseline } of languages) {
    if ([config, baseline].some(f => files.includes(f) || fs.lstatSync(path.join(root, f), { throwIfNoEntry: false }))) continue;
    if (!step.check(p)) continue;
    try { made.push(...step.write(p, busy, { first: true })); }
    catch (e) { console.log(`note ${config} left to set up: ${plain(e.message, root)}`); }
  }
  return made;
}
