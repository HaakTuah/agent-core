// Hostile tests of sync.mjs and look.mjs, run from a scratch project's copy of the core, and the checks that read the
// manifest or the named input list (SECURITY.md, rule 5; the cases each file tries stand in scripts/hostile.mjs, "what the tests of the readers
// of a project's configs share"). Run by the core's tests workflow (.github/workflows/tests.yml). Git and Node's own
// modules.
//
//   node tests/hostile-configs-manifest-link-test.mjs
import fs from "node:fs";
import path from "node:path";
import { configProject, pipe, raw } from "../scripts/hostile.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { notDone, STEPS } from "../scripts/steps.mjs";

const { ok, done } = tally();
const { p, outside, write, run, fails, confined } = configProject("manifest-link", { core: true });
pipe(path.join(outside, "pipe"));

// ---- sync.mjs and look.mjs: core-manifest.md, read as the steps read it (own-files.mjs; #446) ----
// (a manifest that is a link out of the project, to a file or a device, is no file of the project's own: each refuses
// it before it fetches, asks or writes anything; a link cannot be made on Windows)
if (process.platform !== "win32") {
  const away = path.join(outside, "manifest.md"), was = "Core: the-core at 0000000000000000000000000000000000000000, copied whole under `core/`.\n";
  fs.writeFileSync(away, was);
  for (const [what, to] of [["a file outside the project", away], ...(fs.existsSync(path.join(outside, "pipe")) ? [["a pipe, which never ends", path.join(outside, "pipe")]] : [])]) {
    fs.symlinkSync(to, path.join(p, "core-manifest.md"));
    const synced = run("sync.mjs"), looked = run("look.mjs");
    ok(synced.status === 1 && synced.out.includes("a regular file of the project's own") && !raw(synced.out) && synced.ms < 5000, `sync.mjs: a manifest that is a link to ${what} is refused before anything is fetched`);
    ok(fails(looked) && looked.out.includes("no regular file of the project's own") && looked.ms < 5000, `look.mjs: a manifest that is a link to ${what} is refused with its mend, nothing looked at`);
    // (the checks that read the manifest for where things are read it within its bound, never waiting on it)
    for (const script of ["manifest-reads.mjs", "shape.mjs", "choices.mjs", "dose.mjs"]) {
      const r2 = run(script);
      ok(r2.status !== null && !raw(r2.out) && r2.ms < 5000, `${script}: a manifest that is a link to ${what} is read within a bound, in ${r2.ms} ms`);
    }
    fs.rmSync(path.join(p, "core-manifest.md"));
  }
  ok(fs.readFileSync(away, "utf8") === was, "sync.mjs: the manifest outside, which a link named, is left as it was");
  fs.rmSync(away);

  const step = STEPS.filter(s => s.lead === "16 November 2026, hostile tests for every named input");
  const file = "SECURITY.inputs.md", at = path.join(p, file);
  write("SECURITY.md", "5. **Inputs**\n   Inputs in `SECURITY.inputs.md`.\n");
  write(file, "- a message, limits: 1 KB, hostile tests: `a.md`.\n");
  const before = notDone(p, step);
  fs.renameSync(at, path.join(p, "other.md"));
  fs.symlinkSync("other.md", at);
  const after = notDone(p, step);
  ok(!before.length && after.length === 1 && after[0].unread && after[0].mend.includes(file),
    "steps.mjs: the protected input list must hold the items itself, even for a link to another project file");
} else console.log("not run: links for the manifest and rule 5 list need file links unavailable here on Windows");
fs.rmSync(path.join(outside, "pipe"), { force: true });
ok(confined(), "nothing was written outside the project");
done("hostile links in the manifest and named input list");
