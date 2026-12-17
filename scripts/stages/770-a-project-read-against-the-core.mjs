// The stage of scripts/steps/770-a-project-read-against-the-core.mjs: how a project that missed that step holds it, and its mend as the step words it.
// scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { at, read, write } from "../stage-helpers.mjs";
import { takenRules, rules } from "../rules.mjs";

// Synthetic answers in scratch projects only. The recorder may start across UTC midnight.
export function fixtureReport(dir, answers) {
  const text = answers ?? takenRules(rules(at(dir, "core")), read(dir, "core-manifest.md"))
    .map(r => `${r.key} | partly | fixture #1, the review`).join("\n");
  const now = Date.now();
  const days = [now, now + 86400000].map(ms => new Date(ms).toISOString().slice(0, 10));
  for (const day of days) write(dir, `docs/audits/${day}.md`, text);
  return days;
}

export default {
  asked: true,
  // (a project with no reading recorded; the mend runs the command the step words, which the session that took the
  // reading's task runs once its report is written)
  stage: dir => fs.rmSync(at(dir, "checks/core-reading.json"), { force: true }),
  mend: dir => {
    fixtureReport(dir);
    const r = spawnSync(process.execPath, ["core/scripts/core-reading.mjs", "--recorded"], { cwd: dir, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`core-reading.mjs --recorded: ${r.stderr}`);
  },
};
