// Whether a hook's command runs its copy on `main` (floor rule 3: what an agent tool starts by itself runs from its copy
// on `main`; agent-tools-read.mjs): only the starter kit's own forms (KIT_FORMS) show it, whole, each fetching its script
// from the remote's `main` (`git show refs/remotes/origin/main:<path>`), which a session's branch cannot change, and
// running it, perhaps with plain words after it, which that script, main's, reads. Nothing else is read: no other
// command shows where what it runs comes from, so none passes for it. Node's own modules only.
//
//   import { fetchedBy, kitForm, libraryOf } from "./hook-source.mjs";
//   kitForm(command) -> whether it is one of the kit's forms, whole
//   fetchedBy(command) -> the path of the project it fetches from main, or null where it is in neither form
//   libraryOf(command) -> { library, rest } where it reads the script from the commit main pins of a library, at `rest`
//                         there, or null
//   fetchesMain(command) -> whether, in any form, it has git show a file of the remote's main (#1273, point 2)

// The starter kit's two forms of a hook's command in bash, as setup/'s templates write them: its script fetched from main into
// "$f" and run by bash or by node (RUN), perhaps with plain words after it, and nothing else, the second after one or more tests that a file is
// there or is not; only the paths and those words change.
const KIT_PATH = "[\\w.-]+(?:/[\\w.-]+)*", KIT_ARGS = "((?: [\\w.-]+)*)";
// (the path fetched from main, written one way alone: each name starting with a letter, a digit, "_" or "-", so no "."
// or "..", which git reads from the folder it runs in, and no other spelling of the same file)
const FETCHED = "[\\w-][\\w.-]*(?:/[\\w-][\\w.-]*)*";
const kitFetch = (dir, library = "") => `f=\\$\\(git -C "${dir}" --no-replace-objects show refs/remotes/origin/main:(?<fetched>${FETCHED}) 2>/dev/null${library}\\)`;
// What core-path.mjs's hookCommands writes for a copy at another path than core/: the start's first test that the floor
// can be read there, which stops a session that cannot, and, where a library carries the core, the script read from the
// library's commit that main pins when main's own tree holds the library as a commit alone (never the working tree's: a
// branch can commit files that form a bare repository where the library stands, or the folder itself as a link, which git,
// run in that folder or at its .git, finds there and reads objects and a config from; the command names the superproject's
// own module repository, which git gives for the library's path (`--git-path modules/<library>`) and a branch cannot
// commit, so the one git has there is the only one it opens, on every version of git; and the path it shows in the
// library's commit is the one fetched first, below it: fetchedBy() reads the two as one).
const FLOOR_TEST = `\\[ -f "\\$\\{CLAUDE_PROJECT_DIR:-\\.\\}"/${KIT_PATH} \\] \\|\\| \\{ echo "[^"'$\`\\\\]*"; exit 0; \\}; `;
const PIN_FALLBACK = ` \\|\\| \\{ s=\\$\\(git -C "\\$\\{CLAUDE_PROJECT_DIR:-\\.\\}" --no-replace-objects rev-parse refs/remotes/origin/main:(?<library>${FETCHED}) 2>/dev/null\\) && m=\\$\\(git -C "\\$\\{CLAUDE_PROJECT_DIR:-\\.\\}" rev-parse --git-path modules/\\k<library> 2>/dev/null\\) && git -C "\\$\\{CLAUDE_PROJECT_DIR:-\\.\\}" --git-dir="\\$m" --no-replace-objects show "\\$s:(?<rest>${FETCHED})" 2>/dev/null; \\}`;
// How the fetched "$f" is run: handed to bash or to node as its text, or, for a script past the command line Windows
// takes (32,767 characters, all its words together; tool-hooks.mjs), written to a file in a new folder of the hook's own
// (mktemp -d, which only its user can open), run from there and the folder taken away when the hook ends, its input
// left to the script; `env` is what is set before it.
const RUN = env => `(?:${env}(?:bash -c "\\$f"|node --input-type=module -e "\\$f")${KIT_ARGS}|d=\\$\\(mktemp -d\\) \\|\\| exit 1; trap "rm -rf -- \\\\"\\\\\\$d\\\\"" EXIT; printf %s "\\$f" > "\\$d/(?<run>[\\w-][\\w.-]*)"; ${env}node "\\$d/\\k<run>"${KIT_ARGS})`;
// The kit's form of a Codex hook's command on Windows ("commandWindows" in setup/template/codex-hooks.json.tmpl; #2277),
// which needs no bash: a node -e program that starts git from node's own folder, runs nothing outside a repository
// whose root holds .codex/hooks.json, reads its script from main
// as the second form above does, writes it to a new folder of its own and runs it, by node itself or, the work-saved
// hook, by the Git Bash beside git (`git --exec-path`), the folder taken away when it ends; where node runs a script that
// starts bash (the quick check's stop), that Git Bash, if there is one, goes first on its path. Where it cannot, it ends with
// nothing run, perhaps after a line it prints: plain words in a quote of JavaScript's own, letters, digits, spaces and
// a few marks of punctuation alone. It ends by handing node's exit code on, which Windows PowerShell's -Command would otherwise give
// as 1 (cmd hands those words to node, which reads none of them). Only the path fetched, the file's name, the words
// after it and that line change. (Three of its "(" are written \x28, so that no check reading the code's text takes
// these words for a script that starts a program or writes a file.)
const esc = text => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const SAID = "(?:\\{console\\.log\\('[\\w .,:;/()-]*'\\);process\\.exit\\(0\\)\\}|process\\.exit\\(0\\);)";
const NODE_HEAD = esc("node -e \"const c=require\x28'child_process'),f=require('fs'),p=require('path'),o=require('os'),g=a=>c.spawnSync\x28'git',a,{maxBuffer:1e8,cwd:p.dirname(process.execPath)}),t=g(['-C',process.cwd(),'rev-parse','--show-toplevel']);if(t.status||t.error)process.exit(0);const r=String(t.stdout).trim();if(f.existsSync(p.join(r,'.codex','hooks.json'))===false)process.exit(0);const s=g(['-C',r,'--no-replace-objects','show','refs/remotes/origin/main:")
  + `(?<fetched>${FETCHED})` + esc("']);if(s.status||s.error)");
const GIT_BASH = esc("const e=g(['--exec-path']),w=String(e.stdout).trim(),b=p.join(w,'..','..','..','bin','bash'),h=[b+'.exe',b].find(q=>f.existsSync(q));if(e.status||e.error||p.isAbsolute(w)===false||h===undefined)");
const ON_PATH = esc("const e=g(['--exec-path']),w=String(e.stdout).trim(),b=p.join(w,'..','..','..','bin','bash'),h=[b+'.exe',b].find(q=>f.existsSync(q)),v=Object.assign({},process.env,{CLAUDE_PROJECT_DIR:r});if(e.status===0&&p.isAbsolute(w)&&h){for(const k in v)if(k.toUpperCase()==='PATH')delete v[k];v.PATH=[p.dirname(h),process.env.PATH].filter(Boolean).join(p.delimiter)}");
const nodeRun = (program, env = "Object.assign({},process.env,{CLAUDE_PROJECT_DIR:r})") => esc("const d=f.mkdtempSync(p.join(o.tmpdir(),'tmp.'));let x;try{f.writeFileSync\x28p.join(d,'") + "(?<run>[\\w-][\\w.-]*)"
  + esc(`'),s.stdout);x=c.spawnSync(${program},[p.join(d,'`) + "\\k<run>'\\)((?:,'[\\w.-]+')*)"
  + esc(`],{stdio:'inherit',env:${env}})}finally{f.rmSync(d,{recursive:true,force:true})}process.exit(x.status===null?1:x.status)\" ; exit $LASTEXITCODE`);
const KIT_FORMS = [
  new RegExp(`^bash -c '(?:${FLOOR_TEST})?${kitFetch("\\$\\{CLAUDE_PROJECT_DIR:-\\.\\}", `(?:${PIN_FALLBACK})?`)} \\|\\| (?:exit 0|\\{ echo "[^"'$\`\\\\]*"; exit 0; \\}); ${RUN("")}'$`, "u"),
  new RegExp(`^bash -c 'r=\\$\\(git rev-parse --show-toplevel 2>/dev/null\\) \\|\\| exit 0; (?:\\[ (?:! )?-f "\\$r/${KIT_PATH}" \\] \\|\\| exit 0; )+${kitFetch("\\$r")} \\|\\| exit 0; ${RUN('CLAUDE_PROJECT_DIR="\\$r" ')}'$`, "u"),
  new RegExp(`^${NODE_HEAD}${esc("process.exit(0);")}${nodeRun("process.execPath")}$`, "u"),
  new RegExp(`^${NODE_HEAD}${esc("process.exit(0);")}${ON_PATH}${nodeRun("process.execPath", "v")}$`, "u"),
  new RegExp(`^${NODE_HEAD}${SAID}${GIT_BASH}${SAID}${nodeRun("h")}$`, "u"),
];

// What a command in one of the kit's forms matched, its named groups, or null where it is in neither, or reads, where the
// library carries the core, another file of the library's commit than the one it fetched first: the two are one path, the
// library's folder, a "/", then the path in the library.
function matched(command) {
  for (const form of KIT_FORMS) {
    const found = form.exec(String(command));
    if (found) return found.groups.library === undefined || found.groups.fetched === `${found.groups.library}/${found.groups.rest}` ? found.groups : null;
  }
  return null;
}
// The path a command in one of the kit's forms fetches from main, or null where the command is in neither.
export const fetchedBy = command => matched(command)?.fetched ?? null;
export const kitForm = command => fetchedBy(command) !== null;
// Where the command in a kit's form reads the script from the library's commit main pins: { library, rest }, `rest` the
// script's path in the library; null where it has no such fallback, or is in no form.
export function libraryOf(command) {
  const found = matched(command);
  return found?.library === undefined ? null : { library: found.library, rest: found.rest };
}
// Whether a command, in the kit's form or one of its own, has git show a file of the remote's `main` (`git … show
// refs/remotes/origin/main:<path>`, the ref perhaps quoted), read from its words alone: git where a command starts
// (after a line's start, a separator, a brace or a quote, then perhaps then, do, else or exec, then perhaps variables set
// before it, each ending at a space, so a run of them splits one way alone; never in an echo's words or a comment), the path from the repository's root (never ./ or ../, which git reads from the folder it
// runs in), and no redirection of its output (`>`, `1>` or `&>`, never `2>`, which sends only errors aside) right after
// the path. A command past MAIN_MAX characters reads as fetching nothing (the safe mark), so a crafted one costs no
// long match. It does not show that what is fetched is what runs: a hook so read is only marked as it stands ("from":
// "main", agent-tools-entries.mjs), and whether it runs main's copy stays a security judgement.
const MAIN_MAX = 4096;
const FROM_MAIN = /(?:^|[\n;&|({`'"])\s*(?:(?:then|do|else|exec)\s+)?(?:\w+=[^\s;&|]*\s+)*git\b[^;&|\n#]{0,512}?\sshow\s{1,16}["']?refs\/remotes\/origin\/main:(?!\.{1,2}\/)(?=([^\s;&|"'`)]+))\1(?!["']?\s*(?:1|&)?>)/u;
export const fetchesMain = command => String(command).length <= MAIN_MAX && FROM_MAIN.test(String(command));
