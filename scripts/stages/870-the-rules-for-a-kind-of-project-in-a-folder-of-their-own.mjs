// The stage of scripts/steps/870-the-rules-for-a-kind-of-project-in-a-folder-of-their-own.mjs: how a project that
// missed that step holds it, and its mend as the step words it. scripts/steps-stage.mjs loads it, in the order of the names.
import { read, write } from "../stage-helpers.mjs";

const COPIES = "checks/copies.json", KINDS = ', "core/kinds/*.md", "core/kinds/game/*.md"';

export default {
  asked: true,
  // (the manifest's "Paths:" line without the kinds' folder, and the copies config without its patterns; the mend adds both)
  stage: dir => {
    write(dir, "core-manifest.md", read(dir, "core-manifest.md").replace(/^(Paths:.*?)kinds\/, /m, "$1"));
    write(dir, COPIES, read(dir, COPIES).split(KINDS).join(""));
  },
  mend: dir => {
    const manifest = read(dir, "core-manifest.md"), copies = read(dir, COPIES);
    if (!/^Paths:.*\bkinds\//m.test(manifest)) write(dir, "core-manifest.md", manifest.replace(/^(Paths:.*?tools\/, )/m, "$1kinds/, "));
    if (!copies.includes(KINDS)) write(dir, COPIES, copies.split('"core/tasks/*.md"').join(`"core/tasks/*.md"${KINDS}`));
  },
};
