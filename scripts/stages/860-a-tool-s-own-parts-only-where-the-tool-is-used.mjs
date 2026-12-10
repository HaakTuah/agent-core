// The stage of scripts/steps/860-a-tool-s-own-parts-only-where-the-tool-is-used.mjs: how a project that missed that
// step holds it, and its mend as the step words it. scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import toolFiles from "../steps/520-the-agent-tools-files-read-for-copies-and.mjs";
import { at, copies, write } from "../stage-helpers.mjs";

const FILE = ".agents/rules/core.md";

export default {
  // (asked of every project whose copies baseline lists the sentence the kit's two entry files shared, once the sync
  // took one out: its mend is the check's own --write, which drops those windows)
  asked: true,
  // (the stage of the agent tools' files writes a rule of the project's own into Antigravity's folder, by which the
  // project uses the tool: beside it this step asks nothing)
  hiddenBy: [toolFiles.lead],
  // (Antigravity's rule as no kit wrote it, in a project nothing says uses Antigravity: the one process leaves it, and
  // the mend, for a project that does not use the tool, deletes it)
  stage: dir => write(dir, FILE, "---\ntrigger: always_on\n---\nA line of the project's own, where the kit's stood.\n"),
  mend: dir => {
    if (fs.existsSync(at(dir, FILE))) return fs.rmSync(at(dir, FILE));
    const r = copies(dir, "--write");
    if (r.status !== 0) throw new Error(`copies.mjs --write: ${r.stderr}`);
  },
};
