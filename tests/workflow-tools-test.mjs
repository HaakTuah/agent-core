// Checks the glue that runs zizmor and actionlint (scripts/workflow-tools.mjs; #580, #1001): its findings read from each
// tool's output, compared with the base's, and `run()` with fake tools. Run by the core's tests workflow
// (.github/workflows/tests.yml). Split out of tests/workflows-test.mjs (#1017).
//
//   node tests/workflow-tools-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { baseFolder, twiceUnfetched } from "../scripts/workflows.mjs";
import { LONGEST } from "../scripts/yaml-keys.mjs";
import { actionlintFindings, compared, isAction, isWorkflow, line, run, zizmorFindings } from "../scripts/workflow-tools.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0;
const ok = (cond, what, detail = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${what}${cond || !detail ? "" : `\n     ${String(detail).slice(0, 1200)}`}`); if (!cond) failed++; };

// (the tools' findings against the base's (workflow-tools.mjs; #580): of each kind in a file, as many as the base held are
// noted, the rest fail, a line moved is no new finding, and with no base each is noted)
const finding = (file, line, rule = "syntax-check", said = 'key "x" is duplicated') => ({ file, line, tool: "actionlint", rule, said, url: "u" });
const vsBase = compared([finding("a.yml", 4), finding("a.yml", 5), finding("b.yml", 2), finding("a.yml", 9, "expression", "y")], [finding("a.yml", 3)]);
ok(vsBase.notes.length === 1 && /^note a\.yml:4: actionlint's syntax-check: key "x" is duplicated, as on the base\. Mend: /u.test(vsBase.notes[0]) && vsBase.fails.length === 3 && /^FAIL a\.yml:5: /u.test(vsBase.fails[0]) && /^FAIL b\.yml:2: /u.test(vsBase.fails[1]) && vsBase.fails.every(mended),
  "against a base, as many of a kind in a file as the base held are noted, its line aside, and the rest fail, each with its mend; a file or a kind the base lacked fails", [...vsBase.fails, ...vsBase.notes].join("\n"));
// (actionlint writes where a key was first given into what it says: a finding moved down the file, its first one too,
// is the same finding)
const dupKey = (line, first) => finding("a.yml", line, "syntax-check", `key "push" is duplicated in "on" section. previously defined at line:${first},col:3`);
const moved = compared([dupKey(5, 4)], [dupKey(3, 2)]), another = compared([dupKey(5, 4), dupKey(6, 4)], [dupKey(3, 2)]);
ok(moved.fails.length === 0 && moved.notes.length === 1 && /previously defined at line:4,col:3, as on the base\./u.test(moved.notes[0]) && another.fails.length === 1,
  "a key given twice moved down the file, the place actionlint names for its first one with it, is noted, and said as the head says it; a second such finding fails", [...moved.fails, ...moved.notes, ...another.fails].join("\n"));
// (ShellCheck's place in a step's script is written into what actionlint says: an error the base held, its place moved by a line added above it in the same script, is the same finding)
const sc = (at, code = "SC1073") => finding("a.yml", 7, "shellcheck", `shellcheck reported issue in this script: ${code}:error:${at}: Couldn't parse this`);
ok(compared([sc("3:3")], [sc("2:3")]).fails.length === 0 && compared([sc("3:3", "SC1046")], [sc("2:3")]).fails.length === 1, "a ShellCheck error the base held, moved within its script, is noted; one of another code fails");
// (zizmor's severity and the text it flags are of the kind: a finding swapped for another of the same words is new)
const swapped = compared([{ ...finding("a.yml", 4, "template-injection", "code injection"), what: "High\0${{ github.event.issue.title }}" }], [{ ...finding("a.yml", 4, "template-injection", "code injection"), what: "Low\0${{ github.event.issue.number }}" }]);
const kept = compared([{ ...finding("a.yml", 9, "template-injection", "code injection"), what: "High\0x" }], [{ ...finding("a.yml", 4, "template-injection", "code injection"), what: "High\0x" }]);
ok(swapped.fails.length === 1 && kept.fails.length === 0, "a zizmor finding the base held, swapped for one of the same words on other text or at another severity, fails; the same one moved is noted", [...swapped.fails, ...kept.fails].join("\n"));
const noBase = compared([finding("a.yml", 4)], null), fresh = compared([finding("a.yml", 4)], []);
ok(noBase.fails.length === 0 && noBase.notes.length === 1 && !noBase.notes[0].includes("base") && fresh.fails.length === 1, "with no base each is noted and none fails, and where nothing stood before (the core's own) each fails");
const zz = zizmorFindings(JSON.stringify([{ ident: "template-injection", desc: "code injection via template expansion", url: "https://docs.zizmor.sh/audits/#template-injection", ignored: false, determinations: { severity: "High" }, locations: [{ symbolic: { kind: "Related", annotation: "x" }, concrete: { location: { start_point: { row: 2 } } } }, { symbolic: { kind: "Primary", annotation: "may expand into attacker-controllable code" }, concrete: { location: { start_point: { row: 6 } }, feature: "${{ github.event.issue.title }}" } }] }, { ident: "artipacked", desc: "d", ignored: true, locations: [] }]), "w.yml");
const al = actionlintFindings(JSON.stringify([{ kind: "syntax-check", message: "key \"if\" is duplicated", filepath: "w.yml", line: 9 }, { kind: "runner-label", message: "label \"mine\" is unknown", filepath: "w.yml", line: 4 }]), "w.yml");
ok(zz.length === 1 && zz[0].line === 7 && zz[0].what === "High\0${{ github.event.issue.title }}" && zz[0].rule === "template-injection" && /\(may expand into attacker-controllable code\)$/u.test(zz[0].said) && zizmorFindings("not json", "w.yml") === null
  && al.length === 1 && al[0].line === 9 && al[0].rule === "syntax-check" && actionlintFindings("", "w.yml").length === 0 && actionlintFindings("{", "w.yml") === null,
  "zizmor's finding is read at its primary location's line, one it marks ignored left out; actionlint's by its line, a runner label it does not know let pass; output that is no JSON is no answer", JSON.stringify([zz, al]));
 // (a workflow zizmor could not load is said by zizmor where actionlint said nothing of it, and left to actionlint where it did)
if (process.platform !== "win32") {
  const fake = scratchDir("workflow-tools-"), tool = (name, body) => { fs.writeFileSync(path.join(fake, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 }); return path.join(fake, name); };
  try {
    const z = tool("zizmor", "exit 3"), quiet = tool("quiet", "echo '[]'"), loud = tool("loud", `echo '[{"kind":"syntax-check","message":"key \\"on\\" is duplicated","line":2}]'; exit 1`), other = tool("other", `echo '[{"kind":"expression","message":"x","line":2}]'; exit 1`);
    const alone = run(fake, [".github/workflows/w.yml"], { zizmor: z, actionlint: quiet }).found, both = run(fake, [".github/workflows/w.yml"], { zizmor: z, actionlint: loud }).found, unfetched = run(fake, [".github/workflows/w.yml"], { zizmor: z, actionlint: "" }).found, beside = run(fake, [".github/workflows/w.yml"], { zizmor: z, actionlint: other }).found;
    // (ShellCheck, which actionlint runs over each step's script where it is given the program (#590): given the program it
    // is passed on with the pattern that leaves out all below an error, so that an error is a finding and a warning is not;
    // given none, actionlint is told so, and the run says that it had no ShellCheck)
    const argv = tool("argv", `printf '[{"kind":"shellcheck","message":"%s","line":3}]' "$*"; exit 1`);
    const asked = run(fake, [".github/workflows/w.yml"], { zizmor: "", actionlint: argv, shellcheck: "/s/shellcheck" }), unasked = run(fake, [".github/workflows/w.yml"], { zizmor: "", actionlint: argv, shellcheck: "" });
    const said = asked.found[0]?.said ?? "", pattern = said.match(/-ignore (.+?) -pyflakes=/u)?.[1];
    const below = ["SC2086:info:2:8: Double quote", "SC1007:warning:1:5: Remove space", "SC1091:style:1:1: Not following"].map(t => `shellcheck reported issue in this script: ${t}`), error = "shellcheck reported issue in this script: SC1073:error:2:3: Couldn't parse this";
    ok(/-shellcheck=\/s\/shellcheck /u.test(said) && !!pattern && below.every(m => new RegExp(pattern, "u").test(m)) && !new RegExp(pattern, "u").test(error) && /-shellcheck= /u.test(unasked.found[0]?.said ?? "") && asked.bare === false && unasked.bare === true && run(fake, [".github/workflows/w.yml"], { zizmor: "", actionlint: "", shellcheck: "" }).bare === false && run(fake, ["tools/action.yml"], { zizmor: "", actionlint: argv }).bare === false,
      "actionlint is given the ShellCheck program and the pattern that leaves out its info, style and warning lines, not its errors; given none, it is told none, and the run says it had no ShellCheck only where actionlint ran over a workflow", JSON.stringify({ asked, unasked }));
    ok(mended(line({ file: "w.yml", line: 3, tool: "actionlint", rule: "shellcheck", said: error, url: "u" }, "FAIL")) && /shellcheck\.net\/wiki.*# shellcheck disable=/u.test(line({ file: "w.yml", line: 3, tool: "actionlint", rule: "shellcheck", said: error, url: "u" }, "FAIL")),
      "a ShellCheck error in a step's script fails with its own mend: ShellCheck's page for the code, or a disable comment with the reason beside it");
    ok(alone.length === 1 && alone[0].tool === "zizmor" && alone[0].rule === "unread" && !("quiet" in alone[0]) && both.length === 1 && both[0].tool === "actionlint" && unfetched.length === 1 && unfetched[0].rule === "unread" && beside.some(f => f.tool === "zizmor" && f.rule === "unread"),
      "a workflow zizmor could not load is said by zizmor where actionlint did not refuse it (said nothing, said only another kind, or did not run), and left to actionlint where it refused it", JSON.stringify({ alone, both, unfetched, beside }));
  } finally { fs.rmSync(fake, { recursive: true, force: true }); }
}
// (the real programs, where the job's set-up fetched them, as on the runners alone (#590): a script's warning, info and style
// findings are left out, its error stands as actionlint's finding of rule "shellcheck", with the code, severity and line)
if (process.env.ACTIONLINT && process.env.SHELLCHECK) {
  const real = scratchDir("workflow-tools-real-");
  try {
    fs.mkdirSync(path.join(real, ".github/workflows"), { recursive: true });
    const wf = (name, script) => fs.writeFileSync(path.join(real, ".github/workflows", name), `on: push\npermissions: {}\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: |\n${script.split("\n").map(l => `          ${l}`).join("\n")}\n`);
    wf("loose.yml", "x=1\necho $x\nown= bad=1\necho 'a $b'"); wf("broken.yml", "if [ -z \"$1\" ]; then\n  echo none");
    const found = run(real, [".github/workflows/loose.yml", ".github/workflows/broken.yml"], { zizmor: "", actionlint: process.env.ACTIONLINT, shellcheck: process.env.SHELLCHECK }).found;
    ok(found.length > 0 && found.every(f => f.file === ".github/workflows/broken.yml" && f.rule === "shellcheck" && /SC\d+:error:/u.test(f.said)),
      "with ShellCheck, a script that does not parse fails at its error, and one that only loses a quote or leaves a variable bare passes", JSON.stringify(found));
  } finally { fs.rmSync(real, { recursive: true, force: true }); }
} else console.log("ok   (not run here: actionlint and ShellCheck are fetched by the job's set-up on the runners alone, where a pin stands for the system, and this case runs)");
// (ShellCheck's pin for each system actionlint has one for, but Windows on arm64, which ShellCheck publishes no build for
// (#1760): with the system and the download stood in for, each asks its own asset of the maker's release, one that differs
// from its sum is refused and none is given the check, and a system with no pin says so)
if (process.platform !== "win32") {
  const stubs = scratchDir("workflow-tools-sc-"), asked = path.join(stubs, "asked");
  try {
    fs.writeFileSync(path.join(stubs, "uname"), '#!/bin/sh\ncase $1 in -s) echo "$FAKE_S" ;; -m) echo "$FAKE_M" ;; esac\n', { mode: 0o755 });
    fs.writeFileSync(path.join(stubs, "curl"), `#!/bin/sh\nfor a in "$@"; do case $a in https://*) echo "$a" >> "${asked}" ;; esac; done\nwhile [ $# -gt 1 ]; do [ "$1" = -o ] && echo tampered > "$2"; shift; done\n`, { mode: 0o755 });
    for (const name of ["python3", "python"]) fs.writeFileSync(path.join(stubs, name), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
    const fetched = (s, m) => {
      fs.rmSync(asked, { force: true });
      const r = spawnSync("bash", [path.join(import.meta.dirname, "../scripts/workflow-tools.sh")], { encoding: "utf8", env: { ...process.env, FAKE_S: s, FAKE_M: m, RUNNER_TEMP: stubs, PATH: `${stubs}:${process.env.PATH}` } });
      return { ...r, url: (fs.existsSync(asked) ? fs.readFileSync(asked, "utf8") : "").split("\n").find(u => u.includes("/koalaman/shellcheck/")) ?? "" };
    };
    const systems = { "Linux/x86_64": "linux.x86_64.tar.xz", "Linux/aarch64": "linux.aarch64.tar.xz", "Darwin/x86_64": "darwin.x86_64.tar.xz", "Darwin/arm64": "darwin.aarch64.tar.xz", "MINGW64_NT-10.0/x86_64": "zip" };
    const wrong = Object.entries(systems).filter(([sys, asset]) => {
      const r = fetched(...sys.split("/"));
      return !(r.status === 0 && r.url === `https://github.com/koalaman/shellcheck/releases/download/v0.11.0/shellcheck-v0.11.0.${asset}` && !/^SHELLCHECK=/mu.test(r.stdout) && /ShellCheck 0\.11\.0 is not fetched: .*differs from its sums here/u.test(r.stderr));
    }).map(([sys]) => sys);
    const none = fetched("MINGW64_NT-10.0", "aarch64");
    ok(wrong.length === 0 && none.status === 0 && none.url === "" && /ShellCheck 0\.11\.0 is not fetched: no pin stands here for MINGW64_NT-10\.0\/aarch64/u.test(none.stderr),
      "ShellCheck is pinned for Linux and macOS on x86_64 and arm64 and for Windows on x86_64, each asking its own asset of the maker's release and refusing one that differs from its sum; Windows on arm64 has no pin and says so", wrong.join(", ") + none.stderr);
  } finally { fs.rmSync(stubs, { recursive: true, force: true }); }
}
// (the base's texts are read in a git repository of their own, as the head's are, so actionlint reads both with their project)
const bf = baseFolder(os.tmpdir());
try { ok(fs.existsSync(path.join(bf, ".git")) && bf.startsWith(os.tmpdir()), "the base's folder is a git repository of its own under the run's temporary folder, so actionlint reads it as a project", bf); } finally { fs.rmSync(bf, { recursive: true, force: true }); }
// (where actionlint did not run, the core's own reading of a key given twice stands in for it in the core's own files)
const tw = twiceUnfetched([{ file: "a.yml", text: "on:\n  push:\n  push:\n" }, { file: "b.yml", text: "on: push\n" }]).fails;
const twLong = twiceUnfetched([{ file: "l.yml", text: `on: push\n# ${"x".repeat(LONGEST)}\n` }]).fails;
ok(twLong.length === 1 && /longer than .*Mend: cut the file/u.test(twLong[0]) && mended(twLong[0]), "where actionlint did not run, a file past the length read is told to be cut shorter", twLong.join("\n"));
ok(tw.length === 1 && /^FAIL a\.yml:3: the key "push" is given twice in one mapping, first on line 2/u.test(tw[0]) && mended(tw[0]), "where actionlint did not run, a key given twice in the core's own file fails by the core's own reading, with its mend", tw.join("\n"));
const unrun = run(".", [".github/workflows/a.yml", "tools/action.yml", ".github/actions/x/steps.yml"], { zizmor: "", actionlint: "" });
ok(unrun.found.length === 0 && unrun.unrun.join() === "zizmor,actionlint" && run(".", [".github/actions/x/steps.yml"], {}).unrun.length === 0 && isWorkflow(".github/workflows/a.YML") && !isWorkflow("tools/action.yml") && isAction("tools/action.yml"),
  "a tool not fetched is said not run, and finds nothing; none is said not run where it had no file to read");

process.exit(failed ? 1 : 0);
