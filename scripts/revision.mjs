// How the core's scripts read a git revision they are given, written once (#760): the form a revision's name must
// have, so that no option or path reaches git, and the settings git runs with, so that no command of the project's git
// settings runs as it reads: every script at the top of scripts/ that turns them off takes them, save reading.mjs,
// which stands alone; work-saved.sh, a shell script, and staged/scratch-reader.mjs write their own (#1696). A script
// that needs more of git's settings off adds them after these, and one that runs git, or a script that does, in a
// project's repository gives them through git's environment (guardedEnv). Every script at the top of scripts/ that
// starts a program guards its whole process first (guardProcess), as tests/git-guard-test.mjs holds. It imports nothing.
//
//   import { REVISION, SAFE, elsewhere, guardProcess, guardedEnv } from "./revision.mjs";
//   guardProcess();      (the first statement after a script's imports)

// A revision's name: a letter, digit or "_" first, then those, ".", "/", "^", "~" and "-" alone ("origin/main",
// "HEAD^1", "HEAD~2", a commit's name): never an option, a path given as "<rev>:<path>" or a space.
export const REVISION = /^\w[\w./^~-]*$/u;

// git's settings that run a command by themselves, off: a folder read may hold a .git it was handed.
export const SAFE = Object.freeze(["-c", "core.fsmonitor=false"]);

// An environment for git, and for a script that runs git, in a repository whose own settings are not the caller's to
// trust (a folder may come whole from someone else): `env` with each "-c key=value" of `settings` at the end of
// GIT_CONFIG_PARAMETERS, as `git -c` hands settings on, in the one form git reads there ('key=value', a ' written
// '\''): every git reads it, and reads it after the settings of GIT_CONFIG_COUNT, GIT_CONFIG_KEY_<n> and
// GIT_CONFIG_VALUE_<n> and after any `env` holds there already, so each setting stands over the same key set anywhere
// but on git's own command line, while the caller's own settings still hold (an address rewrite, say). Each is given
// once, in that one place, so a setting git adds to rather than replaces (a header) reaches git once. A count out of
// its form, which git would refuse, is left out with its keys and values.
export function guardedEnv(env = process.env, settings = SAFE) {
  if (settings.length % 2 || settings.some((a, i) => (i % 2 === 0 ? a !== "-c" : !/^[^=\s]+=/u.test(a)))) throw new Error("guardedEnv takes \"-c key=value\" pairs alone, which it gives git through its environment. Mend: give it such pairs, or give git the rest as its own arguments");
  const out = { ...env };
  if (out.GIT_CONFIG_COUNT !== undefined && !/^(0|[1-9][0-9]{0,5})$/u.test(out.GIT_CONFIG_COUNT)) {
    for (const name of Object.keys(out)) if (/^GIT_CONFIG_(COUNT|KEY_\d+|VALUE_\d+)$/u.test(name)) delete out[name];
  }
  const given = settings.filter((_, i) => i % 2).map(pair => `'${pair.replaceAll("'", "'\\''")}'`).join(" ");
  const held = env.GIT_CONFIG_PARAMETERS ?? "";
  // (where the caller's are those same settings alone, as in a script a guarded one starts, they stand as they are)
  const last = held === given ? held : [held, given].filter(Boolean).join(" ");
  if (last) out.GIT_CONFIG_PARAMETERS = last;
  return out;
}

// git's own variables that point a command at another repository, index or store than the folder it runs in finds (a
// hook, or a shell that set them, hands them on).
export const elsewhere = /^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|COMMON_DIR|NAMESPACE)$/i;

// The guard of a script's whole process, at its start: none of git's variables that point it elsewhere, and SAFE's
// settings given through its environment (guardedEnv), so every git it runs, its own, that of each module it reads
// through and that of each program it starts, which inherits the environment, lands in the folder it names, with
// core.fsmonitor off. It turns off that setting alone: a command git runs on its own other ways is left to the call
// that runs it. Once a process: a second call changes nothing.
let processGuarded = false;
export function guardProcess() {
  if (processGuarded) return;
  processGuarded = true;
  for (const name of Object.keys(process.env)) if (elsewhere.test(name)) delete process.env[name];
  Object.assign(process.env, guardedEnv(process.env));
}
