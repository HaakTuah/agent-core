// Step writers need a definite answer from Git before touching local work (#2965).
import fs from "node:fs";
import path from "node:path";
import { scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { Busy, MANIFEST, Unwritten, held, marksWritten, writable } from "../scripts/step-writers.mjs";

const { fresh, git, tmp } = scratchRepositories("local-work-"), root = fresh("project");
const { ok, done } = tally();
const put = (f, text) => fs.writeFileSync(path.join(root, f), text);
const marks = "sizes.json", read = () => fs.readFileSync(path.join(root, marks), "utf8");
const write = busy => marksWritten({ root, read }, { marks, json: {} }, j => { j.total = 2; }, busy);
function refused(run, check) {
  try { run(); } catch (e) { return e instanceof Unwritten && check(e); }
  return false;
}
put(marks, "{}\n");
put(".gitignore", "ignored\n");
put(MANIFEST, "Core: first\n");
git(root, "add", "-A");
git(root, "commit", "-qm", "start");
const clean = held(root);
ok(!clean.size && write(clean)[0] === marks && JSON.parse(read()).total === 2, "a clean file can be written");
put(MANIFEST, "Core: second\n");
put("draft", "local");
const busy = held(root);
ok(!busy.has(MANIFEST) && busy.has("draft") && refused(() => write(busy), e => e instanceof Busy), "only the pin change is allowed");
ok(refused(() => writable({ root }, "ignored", busy), e => /git ignores/u.test(e.message)), "ignored files stay protected");

const unknown = e => /git.*check.*again/iu.test(e.message) && !e.message.includes("fixture-detail") && !e.message.includes(tmp);
const bare = path.join(tmp, "bare");
git(tmp, "init", "--bare", "-q", bare);
ok(refused(() => held(bare), unknown), "an unavailable listing gives safe guidance");
ok(refused(() => writable({ root: bare }, marks, clean), unknown), "an unavailable ignore check gives safe guidance");
// Ask Git for a diagnostic without depending on file permissions or the wording of a warning.
const trace = process.env.GIT_TRACE, before = read();
try {
  process.env.GIT_TRACE = "fixture-detail";
  ok(refused(() => held(root), unknown), "an uncertain listing stops the writers");
  ok(refused(() => write(clean), unknown) && read() === before, "an uncertain ignore check leaves the file untouched");
} finally {
  if (trace === undefined) delete process.env.GIT_TRACE;
  else process.env.GIT_TRACE = trace;
}
done("protecting local work");
