// A delegated writer may see the project by its short Windows name before Git or the type checker resolves it (#3238).
import fs from "node:fs";
import path from "node:path";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";
import { proposal, proposed } from "../scripts/step-output.mjs";

const { ok, done } = tally();
const dir = fs.realpathSync.native(scratchDir("step-output-"));
const root = path.join(dir, "project"), alias = path.join(dir, "alias");
fs.mkdirSync(root);
fs.symlinkSync(root, alias, "junction");

const types = "checks/types-baseline.json", copies = "checks/copies-baseline.json";
const text = '{"count": 1}\r\n';
function offer(file, cwd = process.cwd()) {
  const packets = [];
  const output = proposal(alias, bytes => packets.push(bytes)), before = process.cwd();
  try {
    process.chdir(cwd);
    output.writeFileSync(file, text);
  } finally { process.chdir(before); }
  return Buffer.concat(packets);
}

ok(proposed(offer(path.join(alias, types)), types) === text, "a writer using the original root keeps the proposed bytes");
ok(proposed(offer(path.join(root, types)), types) === text, "the type checker can use the real root before the baseline exists");
const packet = offer(copies, root);
ok(proposed(packet, copies) === text, "a relative baseline after changing to Git's root reaches the copies step");
ok(proposed(packet, types) === null && proposed(packet, copies.toUpperCase()) === null, "only the exact approved name matches");
ok(proposed(offer(copies, dir), copies) === null, "the same relative name from another directory is refused");
ok(!fs.existsSync(path.join(root, "checks")), "forming proposals creates no destination");

fs.mkdirSync(path.join(root, "checks"));
fs.symlinkSync(path.join(root, "checks"), path.join(root, "other"), "junction");
ok(proposed(offer("other/copies-baseline.json", root), copies) === null, "a link inside the project cannot make a different name match");
done("step proposal paths");
