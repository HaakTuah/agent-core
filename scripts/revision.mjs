// How the core's scripts read a git revision they are given, written once (#760): the form a revision's name must
// have, so that no option or path reaches git, and the settings git runs with, so that no command of the project's git
// settings runs as it reads: every script at the top of scripts/ that turns them off takes them, save reading.mjs,
// which stands alone; work-saved.sh, a shell script, and staged/scratch-reader.mjs write their own (#1696). A script
// that needs more of git's settings off adds them after these. It imports nothing.
//
//   import { REVISION, SAFE } from "./revision.mjs";

// A revision's name: a letter, digit or "_" first, then those, ".", "/", "^", "~" and "-" alone ("origin/main",
// "HEAD^1", "HEAD~2", a commit's name): never an option, a path given as "<rev>:<path>" or a space.
export const REVISION = /^\w[\w./^~-]*$/u;

// git's settings that run a command by themselves, off: a folder read may hold a .git it was handed.
export const SAFE = Object.freeze(["-c", "core.fsmonitor=false"]);
