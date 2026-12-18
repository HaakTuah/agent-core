// Hostile tests of reading-size.mjs, run from a scratch project's copy of the core (SECURITY.md, rule 5; the cases each
// file tries stand in scripts/hostile.mjs, "what the tests of the readers of a project's configs share"). Run by the
// core's tests workflow (.github/workflows/tests.yml). Git and Node's own modules.
//
//   node tests/hostile-configs-reading-size-test.mjs
import fs from "node:fs";
import path from "node:path";
import { BIG, configProject, pipe, raw } from "../scripts/hostile.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { p, outside, write, gitP, run, fails, confined } = configProject("reading-size", { core: true });

let r;
const sizes = text => { write("checks/sizes.json", text); return run("reading-size.mjs", "checks/sizes.json"); };
const marks = more => JSON.stringify({ each: 20000, read: { "a.md": 20000 }, total: 20000, split: 50000, ...more });
for (const [text, what] of [["null", "null"], ["[]", "a list"], ["5", "a number"], ['"x"', "a string"], [marks({ read: ["a.md"] }), "a read that is a list"], [marks({ skip: [3] }), "a skip of numbers"]])
  ok(fails(sizes(text)), `reading-size.mjs: refuses with its mend a config of the wrong type: ${what}`);
ok(fails(sizes("")) && fails(run("reading-size.mjs", "checks/none.json")) && fails(run("reading-size.mjs")), "reading-size.mjs: refuses with its mend an empty config, one not there, and none named");
for (const n of [-1, 0, 1.5, "1e309", '"20000"']) ok(fails(sizes(marks({ each: "@" }).replace('"@"', n))), `reading-size.mjs: refuses with its mend an "each" of ${n}, out of range`);
fs.writeFileSync(path.join(outside, "x"), "y".repeat(10));
for (const f of ["../outside/x", "/etc/passwd", "C:\\x", "<script>x</script>"]) {
  r = sizes(marks({ read: { [f]: 5 } }));
  ok(fails(r) && r.out.includes("is no tracked file"), `reading-size.mjs: refuses with its mend a file read named ${f}, never counting it`);
}
// (a path the core left is noted only where untracked, with a new path only where the sync's step can write one.
// The summary counts only what the check read, even where a folder stands at the old path: #2472, #2566)
r = sizes(marks({ read: { "a.md": 20000, "core/modules/how-to-work.md": 20000 } }));
ok(r.status === 0 && r.out.includes('note core/modules/how-to-work.md is listed under "read"') && r.out.includes("now core/roles/shared/how-to-work.md"), "reading-size.mjs: a path the core's rules left, under \"read\", is noted with its new one and fails nothing", r.out);
ok(r.out.includes("read by every session: a.md 0.0 KB;"), "reading-size.mjs: the summary leaves out a noted path", r.out);
for (const [old, wrong] of [["core/floor/topics.md", "core/floor/topics/"], ["core/modules/roles.md", "core/tasks/roles.md"], ["core/modules/tests.md", "core/tasks/tests.md"]]) {
  r = sizes(marks({ read: { [old]: 20000 } }));
  ok(r.status === 0 && r.out.includes(`note ${old} is listed under "read"`) && r.out.includes("Mend: name the files") && !r.out.includes(wrong), `reading-size.mjs: a move in parts asks for the files without sending the reader to ${wrong}`, r.out);
}
const old = "core/modules/git.md";
fs.mkdirSync(path.join(p, old), { recursive: true });
r = sizes(marks({ read: { [old]: 20000 } }));
ok(r.status === 0 && r.out.includes(`note ${old}`), "reading-size.mjs: a folder at a noted path is never read", r.out);
fs.rmdirSync(path.join(p, old));
write(old, "old");
gitP("add", old);
r = sizes(marks({ read: { [old]: 2 } }));
ok(fails(r) && r.out.includes(`${old} is 3 bytes, past its mark of 2`), "reading-size.mjs: a tracked file at an old path is held to its mark", r.out);
r = sizes(marks({ read: { "a.md": 20000, "core/modules/none.md": 20000 } }));
ok(fails(r) && r.out.includes("core/modules/none.md is listed under \"read\"") && r.out.includes("is no tracked file"), "reading-size.mjs: a path under the copy that its map does not hold, under \"read\", fails as before", r.out);
ok(fails(sizes(marks({ past: { "../outside/x": 1 } }))), "reading-size.mjs: refuses with its mend a file past the split mark named outside the project");
// (a line of "past" as { "mark", "why" } (#469): a mark out of range or missing, a why of the wrong type, each refused;
// a why too long or of markup is text, printed by no failure, and the line is read as any other)
for (const [line, what] of [[{ mark: 0, why: "x" }, "a mark of 0"], [{ mark: -1, why: "x" }, "a mark of -1"], [{ mark: 1.5, why: "x" }, "a mark of 1.5"], [{ why: "x" }, "no mark"],
  [{ mark: "20000", why: "x" }, "a mark as a string"], [{ mark: 1, why: 7 }, "a why of a number"], [{ mark: 1, why: ["x"] }, "a why of a list"], [{ mark: 1, why: null }, "a why of null"], [[1, "x"], "a list"]])
  ok(fails(sizes(marks({ past: { "a.md": line } }))), `reading-size.mjs: refuses with its mend a line of "past" with ${what}`);
for (const why of ["w".repeat(1 << 20), "<script>alert(1)</script>\n::error::forged"]) {
  r = sizes(marks({ past: { "../outside/x": { mark: 1, why } } }));
  ok(fails(r) && !r.out.includes("<script>") && !r.out.includes("::error::forged") && r.out.length < 100000, "reading-size.mjs: a why too long or of markup is read as text and never printed");
}
// (a tracked file that is a link to a pipe, which never ends, or a folder, is refused before it is read: #446. A pipe,
// not a device: where a fault the mutation tool puts in lets it be read, the read waits until the tool stops it, where
// an endless device would fill the machine's memory)
if (pipe(path.join(outside, "pipe"))) {
  fs.symlinkSync(path.join(outside, "pipe"), path.join(p, "zero.md"));
  fs.symlinkSync(path.join(outside, "x"), path.join(p, "out.md"));
  fs.mkdirSync(path.join(p, "folder.md"));
  fs.writeFileSync(path.join(p, "folder.md/x"), "x\n");
  gitP("add", "zero.md", "out.md", "folder.md/x");
  for (const f of ["zero.md", "out.md", "folder.md"]) {
    r = sizes(marks({ read: { "a.md": 20000, [f]: 5 } }));
    ok(fails(r) && (f === "folder.md" ? r.out.includes("is no tracked file") || r.out.includes("is no regular file") : r.out.includes("is no regular file")) && r.ms < 5000, `reading-size.mjs: refuses with its mend a file read that is ${{ "zero.md": "a link to a pipe", "out.md": "a link to a file outside the project" }[f] ?? "a folder"}, never reading it, in ${r.ms} ms`);
  }
  // (the config is read only where it is a regular file within its bound; of the tracked files, a link is never read
  // to be counted, one to a folder of the project's own among them)
  fs.symlinkSync(path.join(outside, "pipe"), path.join(p, "checks/pipe.json"));
  r = run("reading-size.mjs", "checks/pipe.json");
  ok(fails(r) && r.ms < 5000, `reading-size.mjs: refuses with its mend a config that is a link to a pipe, never reading it, in ${r.ms} ms`);
  fs.rmSync(path.join(p, "checks/pipe.json"));
  // (a config named inside the folder it is run from that is a link leading out of it is refused, never read)
  fs.writeFileSync(path.join(outside, "out.json"), "{}\n");
  fs.symlinkSync(path.join(outside, "out.json"), path.join(p, "checks/out.json"));
  r = run("reading-size.mjs", "checks/out.json");
  ok(fails(r) && r.out.includes("leads out of the project, or nowhere, through the link checks/out.json"), "reading-size.mjs: refuses with its mend a config that is a link leading out of the project, naming the link", r.out);
  fs.rmSync(path.join(p, "checks/out.json")); fs.rmSync(path.join(outside, "out.json"));
  // (one that leads nowhere through no link, a `..` after a part that does not stand, names no link; Windows folds it
  // by its spelling, so the case is held where a `..` is read as the system reads it)
  if (process.platform !== "win32") {
    r = run("reading-size.mjs", "nothere/../x.json");
    ok(fails(r) && r.out.includes("leads out of the project, or nowhere, so it is not read") && !r.out.includes("through the link"), "reading-size.mjs: refuses with its mend a config that leads nowhere through no link, naming none", r.out);
  }
  fs.symlinkSync("folder.md", path.join(p, "inner.md"));
  gitP("add", "inner.md");
  r = sizes(marks({ split: 10 }));
  ok(r.status === 0 && !raw(r.out) && /Past 0\.0 KB: a\.md$/mu.test(r.out), "reading-size.mjs: a tracked link, to a folder among them, is not read to be counted", r.out);
  gitP("rm", "-q", "--cached", "inner.md"); fs.rmSync(path.join(p, "inner.md"));
  gitP("rm", "-q", "--cached", "zero.md", "out.md", "folder.md/x");
  fs.rmSync(path.join(p, "zero.md")); fs.rmSync(path.join(p, "out.md")); fs.rmSync(path.join(p, "folder.md"), { recursive: true });
} else console.log("not run: reading-size.mjs: a file read that is a link to a pipe: no pipe can be made here (Windows)");
r = sizes(marks({ read: Object.fromEntries(Array.from({ length: BIG }, (_, i) => [`f${i}.md`, 5])) }));
ok(fails(r) && r.ms < 5000, `reading-size.mjs: refuses with its mend ${BIG} files read that are not there, in ${r.ms} ms`);
ok(r.out.includes("FAIL: f0.md is listed") && r.out.includes("FAIL: f4.md is listed") && !r.out.includes("f5.md")
  && r.out.includes(`FAIL: ${BIG - 5} more untracked paths`) && r.out.length < 5000 && r.out.includes("git ls-files --recurse-submodules"),
  `reading-size.mjs: names the first five missing paths and counts the rest in ${r.out.length} characters (#2806)`);
const five = { ["gone\n::error::" + "x".repeat(10000)]: 5, b: 5, c: 5, d: 5, e: 5 };
r = sizes(marks({ read: five }));
ok(fails(r) && r.out.includes("gone") && r.out.includes("…") && !r.out.includes("::error::") && r.out.length < 5000
  && r.out.includes("FAIL: e is listed") && !r.out.includes("more untracked"), "reading-size.mjs: shortens a long name safely and omits no path at five");
r = sizes(marks({ read: { ...five, sixth: 5, "core/modules/how-to-work.md": 5, "a.md": 1 } }));
ok(fails(r) && r.out.includes('FAIL: 1 more untracked path under "read"') && !r.out.includes("sixth") && r.out.includes("now core/roles/shared/how-to-work.md")
  && r.out.includes("past its mark of 1"), "reading-size.mjs: after five missing paths, still notes a move and checks a tracked file without counting either as missing");
fs.rmSync(path.join(outside, "pipe"), { force: true });
ok(confined("x"), "reading-size.mjs: nothing was written outside the project");
done("reading-size.mjs's hostile configs");
