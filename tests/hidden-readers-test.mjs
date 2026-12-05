// Tests that step 4's two readers read with the hidden place (#2174): waysOf (scripts/ways.mjs) gives a way whose part
// stands in `hidden/tasks/ways.md` alone, and strongest() (scripts/staged/adviser-starts.mjs) a model a tools' part there
// names. The core's own hidden place stands empty on `main`, so each case writes its file there and takes it away.
//
//   node tests/hidden-readers-test.mjs
import fs from "node:fs";
import path from "node:path";
import { CORE_ROOT } from "../scripts/own-read.mjs";
import { HIDDEN } from "../scripts/hidden.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { waysOf } from "../scripts/ways.mjs";
import { strongest } from "../scripts/staged/adviser-starts.mjs";

const { ok, done } = tally();
const place = path.join(CORE_ROOT, HIDDEN);
const existed = fs.existsSync(place);
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(place, f)), { recursive: true }); fs.writeFileSync(path.join(place, f), t); };
try {
  const before = waysOf().ways.map(w => w.name);
  put("tasks/ways.md", "## A hidden way: `zz-hidden-way`\n- *Task:* x\n- *State:* x\n- *Review:* x\n- *Installs:* none\n- *Floor:* x\n");
  const names = waysOf().ways.map(w => w.name);
  ok(names.includes("zz-hidden-way") && before.every(n => names.includes(n)), "a way whose part stands in the hidden place is read, beside those the module holds");
  put("tools/zz-hidden.md", "strongest, Zzmodel\n");
  const models = strongest();
  ok(models.includes("Zzmodel") && models.length > 1, "a tools' part in the hidden place alone gives its model, beside those of the parts that stand");
} finally {
  if (existed) { fs.rmSync(path.join(place, "tasks/ways.md"), { force: true }); fs.rmSync(path.join(place, "tools/zz-hidden.md"), { force: true }); }
  else fs.rmSync(place, { recursive: true, force: true });
}
done("the hidden readers");
