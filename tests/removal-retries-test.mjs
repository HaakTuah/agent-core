// Holds #2608 and #2623: a folder a program a script or a test started worked in is removed with a retry (`...RETRIED`, from
// `scripts/removal-retries.mjs`, where the wait is written once), never by a plain recursive `fs.rmSync`, which throws
// EPERM on Windows a moment after the program ends (#2584, #2586, #2601). In each listed file, each recursive
// removal there spreads it and the file imports it; a removal of one file, which holds no folder, is left alone. It
// reads the text of the files, since the fault shows on Windows alone. Node's own modules only.
//
//   node tests/removal-retries-test.mjs
import { coreText } from "../scripts/own-read.mjs";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();

/** The calls of `rmSync(...)` in `text` that remove a folder (their arguments say `recursive`) and spread no `RETRIED`,
 *  each as its text. A string or a template in the arguments is skipped over, so a parenthesis in it ends nothing. */
function plainRemovals(text) {
  const plain = [];
  for (const m of text.matchAll(/\brmSync\(/gu)) {
    let depth = 1, i = m.index + m[0].length, quote = null;
    for (; i < text.length && depth > 0; i++) {
      const c = text[i];
      if (quote) { if (c === "\\") i++; else if (c === quote) quote = null; } else if (c === '"' || c === "'" || c === "`") quote = c; else if (c === "(") depth++; else if (c === ")") depth--;
    }
    const call = text.slice(m.index, i);
    if (/\brecursive\b/u.test(call) && !/\.\.\.RETRIED\b/u.test(call)) plain.push(call);
  }
  return plain;
}

// The finder, on its own: the reported case, the nearest that passes, and the nearest that is no folder's removal.
ok(plainRemovals("fs.rmSync(dir, { recursive: true, force: true });").length === 1, "a plain recursive removal is found");
ok(plainRemovals("fs.rmSync(path.join(a, `x(${b})`), { recursive: true });").length === 1, "one whose arguments hold calls, and a parenthesis in a template, is found whole");
ok(plainRemovals("fs.rmSync(dir, { recursive: true, force: true, ...RETRIED });").length === 0, "one that spreads the retry is not");
ok(plainRemovals("fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });").length === 1, "one that writes the wait out again is found: it is written once");
ok(plainRemovals("fs.rmSync(file, { force: true }); fs.rmSync(other);").length === 0, "a removal of a file, with no `recursive`, is not");
ok(plainRemovals("fs.rmSync(a, { recursive: true, ...RETRIED }); fs.rmSync(b, { recursive: true });").length === 1, "of two on a line, only the one that does not retry");

// The wait, written once, and what it holds.
ok(RETRIED.maxRetries === 5 && RETRIED.retryDelay === 200, "the wait is five tries 200 ms apart, as `removeScratch` has it");

// The files #2608 named, where a started program worked in the folder, and the three that already retried.
const FILES = [
  "scripts/check.mjs", "scripts/workflow-run.mjs", "scripts/scratch-core.mjs",
  "scripts/links.mjs", "scripts/replay-start.mjs", "scripts/unused.mjs", "scripts/licence-scan-stage.mjs", "scripts/replay-run.mjs",
  "scripts/pure-sync.mjs", "scripts/sync.mjs", "scripts/attached.mjs", "scripts/mutate.mjs", "scripts/code-scan.mjs", "scripts/core-moved.mjs",
  "scripts/replay.mjs", "scripts/agent-tools-scratch.mjs", "scripts/staged/scratch-reader.mjs", "scripts/staged/scratch-setup.mjs",
  // #2623 includes child processes using files in a folder (Git indexes, tool output and configuration).
  "scripts/checks.mjs", "scripts/toolchain.mjs", "scripts/workflows.mjs", "scripts/pruning.mjs", "scripts/release.mjs",
  "scripts/shape-files.mjs", "scripts/twice.mjs", "scripts/before-ready.mjs", "scripts/strength.mjs", "scripts/copies.mjs",
  "scripts/adoption.mjs", "scripts/types.mjs",
  "tests/codex-windows-test.mjs", "tests/work-saved-test.mjs", "tests/upgrade-test.mjs", "tests/tool-hooks-test.mjs", "tests/steps-write-tools-test.mjs",
  "tests/agent-tools-test.mjs", "tests/hostile-pr-changes-manifest-differences-test.mjs", "tests/replay-setups-test.mjs", "tests/staged-third-test.mjs",
  "tests/pure-sync-test.mjs", "tests/steps-own-configs-test.mjs",
];
for (const file of FILES) {
  const text = coreText(file, { bound: 4 * 1024 * 1024 });
  const plain = plainRemovals(text);
  ok(plain.length === 0 && /import \{ RETRIED \} from "[^"]*removal-retries\.mjs"/u.test(text) && !/\bmaxRetries\b/u.test(text), `${file}: each removal of a folder spreads the one retry`, () => `plain: ${plain.map(c => c.slice(0, 120)).join(" / ")}`);
}

done("the removals of folders a started program worked in");
