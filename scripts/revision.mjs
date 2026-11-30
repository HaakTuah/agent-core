// How the core's scripts read a git revision they are given, written once (#760): the form a revision's name must
// have, so that no option or path reaches git, and the settings git runs with, so that no command of the project's git
// settings runs as it reads: every script at the top of scripts/ that turns them off takes them, save reading.mjs,
// which stands alone; work-saved.sh, a shell script, and staged/scratch-reader.mjs write their own (#1696). A script
// that needs more of git's settings off adds them after these, and one that runs git, or a script that does, in a
// project's repository gives them through git's environment (guardedEnv). It imports nothing.
//
//   import { REVISION, SAFE, guardedEnv } from "./revision.mjs";

// A revision's name: a letter, digit or "_" first, then those, ".", "/", "^", "~" and "-" alone ("origin/main",
// "HEAD^1", "HEAD~2", a commit's name): never an option, a path given as "<rev>:<path>" or a space.
export const REVISION = /^\w[\w./^~-]*$/u;

// git's settings that run a command by themselves, off: a folder read may hold a .git it was handed.
export const SAFE = Object.freeze(["-c", "core.fsmonitor=false"]);

// An environment for git, and for a script that runs git, in a repository whose own settings are not the caller's to
// trust (a folder may come whole from someone else): `env` with each "-c key=value" of `settings` given through git's
// GIT_CONFIG_COUNT, GIT_CONFIG_KEY_<n> and GIT_CONFIG_VALUE_<n>, after those `env` holds already, which still hold (an
// address rewrite the caller set, say), and over any of the same key, the later standing; and, where `env` gives git
// settings as GIT_CONFIG_PARAMETERS does (as `git -c` hands them on), which git reads after the count's, at its end too,
// in the one form every git reads there ('key=value', a ' written '\'').
export function guardedEnv(env = process.env, settings = SAFE) {
  if (settings.length % 2 || settings.some((a, i) => (i % 2 === 0 ? a !== "-c" : !/^[^=\s]+=/u.test(a)))) throw new Error("guardedEnv takes \"-c key=value\" pairs alone, which it gives git through its environment. Mend: give it such pairs, or give git the rest as its own arguments");
  const held = /^(0|[1-9][0-9]{0,5})$/u.test(env.GIT_CONFIG_COUNT ?? "") ? Number(env.GIT_CONFIG_COUNT) : 0;
  const pairs = settings.filter((_, i) => i % 2).map(s => s.split(/=(.*)/su, 2));
  const out = { ...env, GIT_CONFIG_COUNT: String(held + pairs.length), ...Object.fromEntries(pairs.flatMap(([key, value], i) => [[`GIT_CONFIG_KEY_${held + i}`, key], [`GIT_CONFIG_VALUE_${held + i}`, value]])) };
  if (env.GIT_CONFIG_PARAMETERS) out.GIT_CONFIG_PARAMETERS = `${env.GIT_CONFIG_PARAMETERS} ${pairs.map(([key, value]) => `'${`${key}=${value}`.replaceAll("'", "'\\''")}'`).join(" ")}`;
  return out;
}
