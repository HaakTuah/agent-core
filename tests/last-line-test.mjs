// Tests of the guards' two lines (scripts/last-line.mjs; floor/topics/weaknesses.md, "A guard says whether it is the
// last line of defence"; #2251): the core's own hooks' scripts pass; on a scratch folder, a script a hook of any agent
// tool runs that lacks either line, or is not there, fails with its mend, while lines past its opening comment do not
// count and a script no hook runs is not read. Node's own modules only.
//
//   node tests/last-line-test.mjs
import fs from "node:fs";
import path from "node:path";
import { failures, hookScripts } from "../scripts/last-line.mjs";
import { mended } from "../scripts/mend.mjs";
import { root, scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const write = (dir, file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };
const hook = script => `bash -c 'f=$(git -C "\${CLAUDE_PROJECT_DIR:-.}" --no-replace-objects show refs/remotes/origin/main:${script} 2>/dev/null) || exit 0; node --input-type=module -e "$f"'`;
const LINES = "// Last line: no, behind it: the host's protection of main. Done: a step it refuses.\n";

{
  ok(failures(root).length === 0, "every script the core's own hooks run carries a guard's two lines", failures(root).join("\n"));
  ok(["scripts/tool-hooks.mjs", "scripts/work-saved.sh", "scripts/helper-call.mjs", "scripts/merge-report.mjs"].every(s => hookScripts(root).includes(s)), "the scripts are read from each agent tool's settings", hookScripts(root).join(", "));
}

{
  const dir = scratchDir("last-line-");
  write(dir, ".claude/settings.json", JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: hook("scripts/a.mjs") }] }] } }));
  write(dir, ".codex/hooks.json", JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: "command", command: hook("scripts/b.mjs") }] }] } }));
  write(dir, ".kiro/hooks/x.json", JSON.stringify({ then: { command: hook("scripts/c.sh") } }));
  write(dir, "scripts/a.mjs", `// What it does.\n${LINES}import x from "y";\n`);
  write(dir, "scripts/b.mjs", "// What it does. Last line: yes.\nconst x = 1;\n// Done: placed past the opening.\n");
  write(dir, "scripts/c.sh", "#!/usr/bin/env bash\n# Done: a reply ending once.\nmode=$1\n");
  write(dir, "scripts/d.mjs", "// No hook runs it.\n");
  ok(hookScripts(dir).join(" ") === "scripts/a.mjs scripts/b.mjs scripts/c.sh", "the scripts of Claude Code's, Codex's and Kiro's hooks are read, and no other", hookScripts(dir).join(" "));
  const got = failures(dir);
  ok(!got.some(f => f.includes("scripts/a.mjs")), "a script with both lines in its opening comment passes", got.join("\n"));
  ok(got.some(f => f.includes("scripts/b.mjs") && f.includes("Done:")), "a line `Done:` past the opening comment does not count", got.join("\n"));
  ok(got.some(f => f.includes("scripts/c.sh") && f.includes("Last line:")), "a script with no line `Last line:` fails", got.join("\n"));
  ok(!got.some(f => f.includes("scripts/d.mjs")), "a script no hook runs is not read", got.join("\n"));
  write(dir, "scripts/b.mjs", "// Last line: no.\n// Done: a step.\n");
  ok(failures(dir).some(f => f.includes("scripts/b.mjs") && f.includes("Last line:")), "`no` without what stands behind it fails", failures(dir).join("\n"));
  write(dir, "scripts/b.mjs", "// Last line: yesterday's.\n// Done: a step.\n");
  ok(failures(dir).some(f => f.includes("scripts/b.mjs") && f.includes("Last line:")), "a word that only starts with `yes` fails", failures(dir).join("\n"));
  fs.rmSync(path.join(dir, "scripts/a.mjs"));
  ok(failures(dir).some(f => f.includes("scripts/a.mjs") && f.includes("is not there")), "a script a hook names that is not there fails", failures(dir).join("\n"));
  ok(mended(failures(dir).join("\n"), { from: root }), "each failure says its mend", failures(dir).join("\n"));
}

// #2363: use the issued commands, including both ways the kit runs tool-hooks, and the actual opening.
{
  const dir = scratchDir("last-line-issued-"), settings = ".claude/settings.json", tool = "scripts/tool-hooks.mjs";
  const read = file => fs.readFileSync(path.join(root, file), "utf8");
  write(dir, settings, read(settings));
  for (const script of hookScripts(dir)) write(dir, script, read(script));
  const check = (script, text, guard, line) => {
    write(dir, script, text);
    const got = failures(dir);
    ok(got.some(f => f.includes(script) && f.includes(guard) && f.includes(line)) && mended(got.join("\n"), { from: root }),
      `${guard} needs its own ${line} in ${script}, with a mend`, got.join("\n"));
  };
  const original = read(tool);
  check(tool, original.replace("// - message.", "// - messages."), "message", "Last line:");
  check(tool, original.replace("// - allowed calls", "// - other calls"), "allowed calls", "Done:");
  check(tool, original.replace("// - edit. Last line: yes", "// - edit. Last line: no."), "edit", "Last line:");
  write(dir, tool, original);
  const merge = "scripts/merge-report.mjs";
  check(merge, read(merge).replace("Done: a command", "A command"), "commit", "Done:");
  check(merge, read(merge).replace("Done: the", "The"), "stop", "Done:");
}

{
  const dir = scratchDir("last-line-modes-"), script = "scripts/pair.mjs";
  const command = mode => hook(script).slice(0, -1) + " " + mode + "'";
  const settings = mode => write(dir, ".codex/hooks.json", JSON.stringify({ hooks: { Stop: [{ hooks:
    ["first", mode, "first"].map(name => ({ type: "command", command: command(name) })) }] } }));
  const pairs = "// - first. Last line: yes. Done:\n//   an early end.\n// - next. Last line: yes. Done: a late start.\n";
  write(dir, script, pairs);
  settings("next");
  ok(!failures(dir).length, "a repeated command needs one pair and Done: can wrap", failures(dir).join("\n"));
  write(dir, script, pairs.replace("//   an early end.\n", ""));
  ok(failures(dir).some(f => f.includes("first") && f.includes("Done:")), "Done: cannot borrow the next guard's text");
  write(dir, script, pairs);
  settings("other");
  const got = failures(dir);
  ok(got.some(f => f.includes(script) && f.includes("other")) && mended(got.join("\n"), { from: root }),
    "changing just the called guard exposes a missing pair even with the same number of pairs", got.join("\n"));
}

done("the guards' two lines");
