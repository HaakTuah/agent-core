// Tests that the licence check reads the floor's licence topic with the hidden place (#2179, #692 point 13, step 4):
// floorList (scripts/licences.mjs) gives rule 10's list where the topic's text stands in `hidden/floor/topics/licences.md`
// alone. Run on a copy of the scripts in a scratch folder, which is then a core root of its own, so the checkout's own
// hidden place is never written.
//
//   node tests/licences-hidden-test.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CORE_ROOT } from "../scripts/own-read.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const topic = "floor/topics/licences.md";
const made = scratchDir("licences-hidden-");
fs.cpSync(path.join(CORE_ROOT, "scripts"), path.join(made, "scripts"), { recursive: true });
const from = path.join(made, "scripts/licences.mjs");
let loads = 0;
const load = async () => (await import(`${pathToFileURL(from).href}?${++loads}`)).floorList();

const stands = path.join(made, topic);
fs.mkdirSync(path.dirname(stands), { recursive: true });
fs.copyFileSync(path.join(CORE_ROOT, topic), stands);
const whole = await load();
ok(Array.isArray(whole.any) && whole.any.length > 0, "where the topic stands as it is, rule 10's list is read", JSON.stringify(whole));

fs.mkdirSync(path.join(made, "hidden/floor/topics"), { recursive: true });
fs.renameSync(stands, path.join(made, "hidden", topic));
const hidden = await load();
ok(JSON.stringify(hidden) === JSON.stringify(whole), "where the topic stands in the hidden place alone, the list is the same", JSON.stringify(hidden));
done("the licence topic's reader");
