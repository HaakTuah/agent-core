// Stage a tracked Rust fixture for the starter to adopt. Keep every existing
// source and test in the shape check. Only the new fixture belongs to copies alone.
import fs from "node:fs";
import { copiesConfig } from "../check-configs.mjs";
import { gitExec } from "../git-entry.mjs";
import { where } from "../reading.mjs";
import { at, copies, readJson, write } from "../stage-helpers.mjs";
import { project } from "../steps.mjs";

const file = "fixtures/staged-copies.rs", except = ":!" + file;
const stageFile = dir => gitExec(["add", "-A", "--", file], { cwd: dir, stdio: "ignore" });

export default {
  stage: dir => {
    const p = project(dir), shape = where(p.manifest);
    if (p.read(shape) !== null) {
      const config = readJson(dir, shape);
      if (!config.code.includes(except)) config.code.push(except);
      write(dir, shape, JSON.stringify(config, null, 2) + "\n");
    }
    const baseline = readJson(dir, copiesConfig(p)).baseline, held = readJson(dir, baseline);
    delete held.rust;
    write(dir, baseline, JSON.stringify(held, null, 2) + "\n");
    write(dir, file, "pub fn estimate() -> usize { 30 }\n");
    stageFile(dir);
  },
  mend: dir => {
    const result = copies(dir, "--rust");
    if (result.status !== 0) throw new Error(`copies.mjs --rust failed. ${result.stderr}`);
  },
  after: dir => {
    fs.unlinkSync(at(dir, file));
    stageFile(dir);
    const shape = where(project(dir).manifest);
    if (fs.existsSync(at(dir, shape))) {
      const config = readJson(dir, shape);
      config.code = config.code.filter(spec => spec !== except);
      write(dir, shape, JSON.stringify(config, null, 2) + "\n");
    }
  },
};
