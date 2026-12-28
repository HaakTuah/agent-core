// A pre-Rust baseline beside Rust source. The earlier shape step removes both files.
import fs from "node:fs";
import { at, readJson, write } from "../stage-helpers.mjs";
import python from "./720-the-shape-check-reads-the-functions-of-python-on.mjs";
import config from "../steps/370-how-code-is-put-together.mjs";

export default {
  hiddenBy: [config.lead],
  stage(dir) {
    write(dir, "src/measure.rs", "fn work() {}\n");
    const file = "checks/shape-baseline.json";
    if (!fs.existsSync(at(dir, file))) return;
    const old = readJson(dir, file);
    old.reads = (old.reads ?? []).filter(r => r !== "rust-tree");
    write(dir, file, JSON.stringify(old));
  },
  mend: python.mend,
};
