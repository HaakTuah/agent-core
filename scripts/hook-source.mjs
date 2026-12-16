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

// The starter kit's two forms of a hook's command in bash, as setup/'s templates write them for every hook but the edit
// and commit hooks, and an older kit's wrote those too (the node forms below): its script fetched from main into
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
// left to the script, perhaps told the whole seconds the command has spent before it (bash's SECONDS; tool-hooks.mjs,
// BUDGET), which an older kit's form does not tell; `env` is what is set before it.
const RUN = env => `(?:${env}(?:bash -c "\\$f"|node --input-type=module -e "\\$f")${KIT_ARGS}|d=\\$\\(mktemp -d\\) \\|\\| exit 1; trap "rm -rf -- \\\\"\\\\\\$d\\\\"" EXIT; printf %s "\\$f" > "\\$d/(?<run>[\\w-][\\w.-]*)"; ${env}(?:HOOK_SECONDS=\\$SECONDS )?node "\\$d/\\k<run>"${KIT_ARGS})`;
// The kit's form of a Codex hook's command on Windows ("commandWindows" in setup/template/codex-hooks.json.tmpl; #2277),
// which needs no bash: Windows' own cmd.exe, named by its full path, which sets a variable of its own and starts a
// node -e program written with no space and no mark that cmd, Windows PowerShell or PowerShell 7 reads, so each passes
// the command alike. The program starts git from node's own folder, runs nothing outside a repository whose root holds
// .codex/hooks.json, reads its script from main as the second form above does, writes it to a new folder of its own and
// runs it, by node itself or, the work-saved hook, by the Git Bash beside git (`git --exec-path`), the folder taken away
// when it ends; where node runs a script that starts bash (the quick check's stop), that Git Bash, if there is one, goes
// first on its path. Where it cannot, it ends with nothing run, perhaps after a line it prints (the start's, too, where it
// runs outside a repository in Windows' own folder, as cmd.exe does where a project is on a network path), or, where
// git cannot read the repository or main's copy before an edit or a command, refuses the call, its line on the error
// stream (REFUSED): words and "_" for each space,
// in a quote of JavaScript's own that none of its marks ends. It ends by handing node's exit code on, which PowerShell's
// -Command would otherwise give as 1 (cmd hands those words to node, which reads none of them). Only the path fetched,
// the file's name, the words after it and that line change. (Three of its "(" are written \x28, so that no check
// reading the code's text takes these words for a script that starts a program or writes a file.)
// The kit's edit and commit hooks elsewhere (#2616) run the same program as `node -e "…"`, which holds no $, `, \ or !
// for a shell to read within its double quotes: Codex's and Kiro's as above, each with its tests that a file is there or
// is not; Claude Code's from the folder it names, with the library's pin where one carries the core (NODE_PIN); and
// each git bounded by the hook's budget, as the Windows form's edit and commit hooks are too.
const esc = text => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const SAID = "(?:\\{console\\.log\\('[\\w.,:;/()-]*'\\.split\\('_'\\)\\.join\\(String\\.fromCharCode\\(32\\)\\)\\);process\\.exit\\(0\\)\\}|process\\.exit\\(0\\);)";
const REFUSED = "\\{console\\.error\\('[\\w.,:;/()-]*'\\.split\\('_'\\)\\.join\\(String\\.fromCharCode\\(32\\)\\)\\);process\\.exit\\(2\\)\\}";
// (outside a repository it ends, the start saying so in a line where it runs in Windows' own folder, or refuses)
const HERE = `(?:${esc("process.exit(0);")}|${REFUSED}|${esc("{if(process.cwd().toLowerCase()===String(process.env.SystemRoot).toLowerCase())console.log('")}[\\w.,:;/()-]*${esc("'.split('_').join(String.fromCharCode(32)));process.exit(0)}")})`;
// (each git it starts ended where it runs past the time the hook's own budget leaves, counted from node's start: the
// edit and commit hooks' forms (#2616), an older kit's and the other hooks' with no bound)
const BOUND = `(?:${esc(",timeout:Math.max(1,")}(?<bound>\\d{1,6})${esc("-Math.floor(process.uptime()*1e3)),killSignal:'SIGKILL'")})`;
const GIT_OF = bound => esc("c=require\x28'child_process');f=require('fs');p=require('path');o=require('os');g=function(a){return(c.spawnSync\x28'git',a,{maxBuffer:1e8,cwd:p.dirname(process.execPath)") + bound + esc("}))};n=function(q){if(q.error)return(1);return(q.status===null?1:q.status)};");
// (the project's root: git's, holding the tool's own file named, else nothing run; or, in Claude Code's, the folder it
// names)
const FILE_TEST = not => esc("if(f.existsSync(p.join(r") + "(?:,'\\.?[\\w-][\\w.-]*')+" + esc("))") + not + esc(")process.exit(0);");
const FOUND_ROOT = tests => esc("t=g(['-C',process.cwd(),'rev-parse','--show-toplevel']);if(n(t))") + HERE + esc("r=String(t.stdout).trim();") + tests;
const NAMED_ROOT = esc("r=p.resolve(process.env.CLAUDE_PROJECT_DIR||'.');");
const FETCH = esc("s=g(['-C',r,'--no-replace-objects','show','refs/remotes/origin/main:") + `(?<fetched>${FETCHED})` + esc("']);");
// (where a library carries the core: as PIN_FALLBACK, each step only where the one before it gave its answer)
const NODE_PIN = esc("if(n(s)){u=g(['-C',r,'--no-replace-objects','rev-parse','refs/remotes/origin/main:") + `(?<library>${FETCHED})` + esc("']);if(n(u)===0){m=g(['-C',r,'rev-parse','--git-path','modules/") + "\\k<library>"
  + esc("']);if(n(m)===0)s=g(['-C',r,'--git-dir='+String(m.stdout).trim(),'--no-replace-objects','show',String(u.stdout).trim()+':") + `(?<rest>${FETCHED})` + esc("'])}}");
const WINDOWS = [esc("C:\\Windows\\System32\\cmd.exe /d /s /c \"set NoDefaultCurrentDirectoryInExePath=1&&node -e "), esc("\" ; exit $LASTEXITCODE")];
const UNIX = [esc('node -e "'), esc('"')];
const NODE_HEAD = WINDOWS[0] + GIT_OF(`${BOUND}?`) + FOUND_ROOT(FILE_TEST(esc("===false"))) + FETCH + esc("if(n(s))");
const GIT_BASH = esc("e=g(['--exec-path']);w=String(e.stdout).trim();b=p.join(w,'..','..','..','bin','bash');h=[b+'.exe',b].filter(function(q){return(f.existsSync(q))})[0];k=n(e);if(p.isAbsolute(w)===false)k=1;if(h===undefined)k=1;if(k)");
const ON_PATH = esc("e=g(['--exec-path']);w=String(e.stdout).trim();b=p.join(w,'..','..','..','bin','bash');h=[b+'.exe',b].filter(function(q){return(f.existsSync(q))})[0];k=n(e);if(p.isAbsolute(w)===false)k=1;if(h===undefined)k=1;v=Object.assign({},process.env,{CLAUDE_PROJECT_DIR:r});if(k===0){Object.keys(v).filter(function(y){return(y.toUpperCase()==='PATH')}).forEach(function(y){delete(v[y])});v.PATH=[p.dirname(h),process.env.PATH].filter(Boolean).join(p.delimiter)}");
// (the script's environment: the project's folder, and perhaps, as RUN's, the whole seconds node has run before it)
const PROJECT_ENV = esc("Object.assign({},process.env,{CLAUDE_PROJECT_DIR:r") + `(?:${esc(",HOOK_SECONDS:String(Math.floor(process.uptime()))")})?` + esc("})");
// (in Claude Code's, which names the project's folder itself, the seconds alone)
const CLAUDE_ENV = esc("Object.assign({},process.env,{HOOK_SECONDS:String(Math.floor(process.uptime()))})");
const nodeRun = (program, env = PROJECT_ENV) => esc("d=f.mkdtempSync(p.join(o.tmpdir(),'tmp.'));try{f.writeFileSync\x28p.join(d,'") + "(?<run>[\\w-][\\w.-]*)"
  + esc(`'),s.stdout);x=c.spawnSync(${program},[p.join(d,'`) + "\\k<run>'\\)((?:,'[\\w.-]+')*)"
  + esc("],{stdio:'inherit',env:") + env + esc("})}finally{f.rmSync(d,{recursive:true,force:true})}process.exit(x.status===null?1:x.status)");
// Where main's copy, or in Codex's and Kiro's form the repository, cannot be read: the hook ends, letting its call
// through, perhaps after a line it prints, or refuses the call, saying why on its error stream (#2475); in bash, and in
// the Windows form, its words as SAID's are.
const LINE = `"[^"'$\`\\\\]*"`;
const REFUSES = `\\{ echo ${LINE} >&2; exit 2; \\}`;
const UNREAD = `(?:exit 0|\\{ echo ${LINE}; exit 0; \\}|${REFUSES})`;
const KIT_FORMS = [
  new RegExp(`^bash -c '(?:${FLOOR_TEST})?${kitFetch("\\$\\{CLAUDE_PROJECT_DIR:-\\.\\}", `(?:${PIN_FALLBACK})?`)} \\|\\| ${UNREAD}; ${RUN("")}'$`, "u"),
  new RegExp(`^bash -c 'r=\\$\\(git rev-parse --show-toplevel 2>/dev/null\\) \\|\\| (?:exit 0|${REFUSES}); (?:\\[ (?:! )?-f "\\$r/${KIT_PATH}" \\] \\|\\| exit 0; )+${kitFetch("\\$r")} \\|\\| ${UNREAD}; ${RUN('CLAUDE_PROJECT_DIR="\\$r" ')}'$`, "u"),
  new RegExp(`^${NODE_HEAD}(?:${esc("process.exit(0);")}|${REFUSED})${nodeRun("process.execPath")}${WINDOWS[1]}$`, "u"),
  new RegExp(`^${NODE_HEAD}${esc("process.exit(0);")}${ON_PATH}${nodeRun("process.execPath", "v")}${WINDOWS[1]}$`, "u"),
  new RegExp(`^${NODE_HEAD}${SAID}${GIT_BASH}${SAID}${nodeRun("h")}${WINDOWS[1]}$`, "u"),
  new RegExp(`^${UNIX[0]}${GIT_OF(BOUND)}${NAMED_ROOT}${FETCH}(?:${NODE_PIN})?${esc("if(n(s))")}${REFUSED}${nodeRun("process.execPath", CLAUDE_ENV)}${UNIX[1]}$`, "u"),
  new RegExp(`^${UNIX[0]}${GIT_OF(BOUND)}${FOUND_ROOT(`(?:${FILE_TEST(`(?:${esc("===false")})?`)})+`)}${FETCH}${esc("if(n(s))")}${REFUSED}${nodeRun("process.execPath")}${UNIX[1]}$`, "u"),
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
