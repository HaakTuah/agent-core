// Which single file a step runs (#1615). Read literal arguments in command position only.
// Leave compound scripts, extra files and uncertain working folders out of the record.
import { cargoScope } from "./cargo-tests.mjs";
import { commands, uncommented } from "./step-commands.mjs";

// A file argument to an interpreter is literal. Test framework filters can match other
// files too, even when quoted and identical to a known path (Vitest, #2480).
const INTERPRETERS = new Set(["node", "bash", "sh", "python", "python3", "ruby", "php"]);

// The printer and the suite timer preserve the command's exit status. Each runs the next program.
function unwrapped(words) {
  let args = words;
  if (args[0] === "node" && /^(?:core\/)?scripts\/printer\.mjs$/u.test(args[1])) args = args.slice(2);
  if (args[0] === "node" && /^(?:core\/)?(?:scripts|checks)\/shape\.mjs$/u.test(args[1])) {
    const at = args[2]?.endsWith(".json") ? 3 : 2;
    if (args[at] !== "--suite" || args[at + 2] !== "--") return [];
    args = args.slice(at + 3);
  }
  return args;
}

function target(args) {
  const [program, file, option] = args;
  if (args.length === 1 && program?.startsWith("./")) return program;
  if (args.length === 2 && INTERPRETERS.has(program)) return file;
  if (program === "node" && args.length === 3 && file === "--test") return option;
  if (program === "node" && args.length === 4 && ["--part", "--tool"].includes(option)) return file;
  return null;
}

function directCommand(run) {
  // A block may introduce its command with a plain message. No pipelines, substitutions or control flow.
  const lines = run.split("\n").map(l => uncommented(l).trim()).filter(Boolean);
  const last = lines.pop();
  if (!last || !lines.every(l => /^echo [\w .-]+$/u.test(l)) || !/^[-\w "'$./:+=\t]+$/u.test(last)) return [];
  const [words, more] = commands(last);
  if (!words || more) return [];
  return unwrapped(words.map(w => w.dynamic ? null : w.text));
}

function singleTest(args, tests) {
  const arg = target(args);
  if (!arg || arg.startsWith("-")) return null;
  const file = arg.replace(/^\.\//u, "");
  return tests.has(file) ? file : null;
}

export function stepTargets(run, tests) {
  const args = directCommand(run);
  return { test: singleTest(args, tests), scope: cargoScope(args) };
}
