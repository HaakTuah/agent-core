// Which single file a step runs (#1615). Read literal arguments in command position only.
// Leave compound scripts, extra files and uncertain working folders out of the record.
import { commands, uncommented } from "./step-commands.mjs";

const DIRECT = new Set(["node", "bash", "sh", "python", "python3", "pytest", "ruby", "php", "bun", "jest", "vitest"]);
const MULTI = new Set(["python -m pytest", "python3 -m pytest", "node --test", "bun test", "deno test", "dotnet test", "npx jest", "npx vitest"]);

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

function target(words) {
  const args = unwrapped(words);
  if (args[0] === "node" && args.length === 4 && ["--part", "--tool"].includes(args[2])) return args[1];
  const program = args.slice(0, -1).join(" ");
  if (DIRECT.has(program) || MULTI.has(program)) return args.at(-1);
  return args.length === 1 && args[0]?.startsWith("./") ? args[0] : null;
}

export function singleTest(run, tests) {
  // A block may introduce its command with a plain message. No pipelines, substitutions or control flow.
  const lines = run.split("\n").map(l => uncommented(l).trim()).filter(Boolean);
  const last = lines.pop();
  if (!last || !lines.every(l => /^echo [\w .-]+$/u.test(l)) || !/^[-\w "'$./:+=\t]+$/u.test(last)) return null;
  const [words, more] = commands(last);
  if (!words || more) return null;
  const file = target(words.map(w => w.dynamic ? null : w.text))?.replace(/^\.\//u, "");
  return tests.has(file) ? file : null;
}
