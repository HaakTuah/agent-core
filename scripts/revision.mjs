// How the core's scripts read a git revision they are given, written once (#760): the form a revision's name must
// have, so that no option or path reaches git, and the settings git runs with, so that no command of the project's git
// settings runs as it reads: every script at the top of scripts/ that turns them off takes them, save reading.mjs,
// which stands alone; work-saved.sh, a shell script, and staged/scratch-reader.mjs write their own (#1696). A script
// that needs more of git's settings off adds them after these, and one that runs git, or a script that does, in a
// project's repository gives them through git's environment (guardedEnv). Every script at the top of scripts/ that
// starts a program guards its whole process first (guardProcess), and starts git through git-entry.mjs alone, which
// gives git the environment gitEnv makes and refuses a repository whose own settings hold one outside ALLOWED
// (refusedSettings), as tests/git-guard-test.mjs holds. It imports nothing.
//
//   import { REVISION, SAFE, elsewhere, guardProcess, guardedEnv } from "./revision.mjs";
//   guardProcess();      (the first statement after a script's imports)
import { own } from "./own-mend.mjs";

// A revision's name: a letter, digit or "_" first, then those, ".", "/", "^", "~" and "-" alone ("origin/main",
// "HEAD^1", "HEAD~2", a commit's name): never an option, a path given as "<rev>:<path>" or a space.
export const REVISION = /^\w[\w./^~-]*$/u;

// The null device, by the name git reads as it on every system (Git for Windows maps it).
export const NULL_DEVICE = "/dev/null";

// git's settings that run a command by themselves, off: a folder read may hold a .git it was handed, so its
// fsmonitor is off and its hooks are looked for where there are none; and a command that would go on into a
// submodule, which may not be filled yet, stays in the repository (a fetch and a push are also told so on the
// command line: git-entry.mjs).
export const SAFE = Object.freeze([
  "-c",
  "core.fsmonitor=false",
  "-c",
  `core.hooksPath=${NULL_DEVICE}`,
  "-c",
  "submodule.recurse=false",
]);

// An environment for git, and for a script that runs git, in a repository whose own settings are not the caller's to
// trust (a folder may come whole from someone else): `env` with each "-c key=value" of `settings` at the end of
// GIT_CONFIG_PARAMETERS, as `git -c` hands settings on, in the one form git reads there ('key=value', a ' written
// '\''): every git reads it, and reads it after the settings of GIT_CONFIG_COUNT, GIT_CONFIG_KEY_<n> and
// GIT_CONFIG_VALUE_<n> and after any `env` holds there already, so each setting stands over the same key set anywhere
// but on git's own command line, while the caller's own settings still hold (an address rewrite, say). Each is given
// once, in that one place, so a setting git adds to rather than replaces (a header) reaches git once. A count out of
// its form, which git would refuse, is left out with its keys and values.
export function guardedEnv(env = process.env, settings = SAFE) {
  if (
    settings.length % 2 ||
    settings.some((a, i) => (i % 2 === 0 ? a !== "-c" : !/^[^=\s]+=/u.test(a)))
  )
    throw new Error(
      own`guardedEnv takes \"-c key=value\" pairs alone, which it gives git through its environment. Mend: give it such pairs, or give git the rest as its own arguments`,
    );
  const out = { ...env };
  if (out.GIT_CONFIG_COUNT !== undefined && !/^(0|[1-9][0-9]{0,5})$/u.test(out.GIT_CONFIG_COUNT)) {
    for (const name of Object.keys(out))
      if (/^GIT_CONFIG_(COUNT|KEY_\d+|VALUE_\d+)$/u.test(name)) delete out[name];
  }
  const given = settings
    .filter((_, i) => i % 2)
    .map((pair) => `'${pair.replaceAll("'", "'\\''")}'`)
    .join(" ");
  const held = env.GIT_CONFIG_PARAMETERS ?? "";
  // (where the caller's are those same settings alone, as in a script a guarded one starts, they stand as they are)
  const last = held === given ? held : [held, given].filter(Boolean).join(" ");
  if (last) out.GIT_CONFIG_PARAMETERS = last;
  return out;
}

// git's own variables that point a command at another repository, index or store than the folder it runs in finds (a
// hook, or a shell that set them, hands them on).
export const elsewhere =
  /^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|COMMON_DIR|NAMESPACE)$/i;

// The variables that name a program for git to run, or a file of settings or templates beside the repository's own:
// gitEnv drops them, and gives git's editor and pager as the values git runs nothing for.
export const runs =
  /^(GIT_(EXEC_PATH|SSH|SSH_COMMAND|ASKPASS|ASK_YESNO|EXTERNAL_DIFF|PAGER|EDITOR|SEQUENCE_EDITOR|PROXY_COMMAND|CONFIG|CONFIG_SYSTEM|CONFIG_GLOBAL|TEMPLATE_DIR)|SSH_ASKPASS|PAGER|EDITOR|VISUAL)$/i;

// The settings git may take from a repository's own files, and from the caller's environment: none names a program
// for git to run. A key is matched as git prints it, its section and name in lower case. Those a project's checkout
// commonly holds are here (git's own, a host's checkout, an editor's, a hooks manager's, large-file storage's); the
// fsmonitor and hooks settings are allowed since SAFE's, given after, stand over them, and an include is allowed since
// the settings it brings in are read and held to the same list, where it holds whatever branch is out or remote is set
// (plain, or on the repository's folder), so what was read is what git reads later in the same folder; the
// garbage collector's are named one by one, since one of them (its hook for recent objects) runs a command. Anything
// else is refused (refusedSettings).
export const ALLOWED = [
  /^core\.(repositoryformatversion|filemode|bare|logallrefupdates|ignorecase|precomposeunicode|symlinks|autocrlf|eol|safecrlf|quotepath|checkstat|trustctime|longpaths|untrackedcache|splitindex|commitgraph|multipackindex|preloadindex|abbrev|compression|loosecompression|bigfilethreshold|sparsecheckout|sparsecheckoutcone|sharedrepository|warnambiguousrefs|worktree|excludesfile|attributesfile|fsmonitor|hookspath)$/,
  /^extensions\.[a-z]+$/,
  /^remote\..+\.(url|pushurl|fetch|push|tagopt|prune|prunetags|mirror|promisor|partialclonefilter|skipdefaultupdate|skipfetchall|gh-resolved)$/,
  /^branch\..+\.(?!mergeoptions$)[a-z][a-z0-9-]*$/,
  /^(user|author|committer)\.(name|email)$/,
  /^user\.(signingkey|useconfigonly)$/,
  /^(commit|tag)\.gpgsign$/,
  /^gpg\.format$/,
  /^commit\.template$/,
  /^gc\.((.+\.)?reflogexpire(unreachable)?|aggressivedepth|aggressivewindow|auto|autopacklimit|autodetach|bigpackthreshold|writecommitgraph|logexpiry|packrefs|cruftpacks|maxcruftsize|pruneexpire|worktreepruneexpire|rerereresolved|rerereunresolved)$/,
  /^(maintenance|color|column|i18n)\./,
  /^(pack|index|feature|advice|status|rerere|fetch|push|blame)\.[a-z]+$/,
  /^pull\.(ff|rebase)$/,
  /^init\.defaultbranch$/,
  /^merge\.(ff|conflictstyle|renames|log|stat|autostash|renamelimit|directoryrenames|verbosity)$/,
  /^diff\.(renames|algorithm|indentheuristic|mnemonicprefix|noprefix|relative|statgraphwidth|submodule|colormoved|context|interhunkcontext|renamelimit|ignoresubmodules)$/,
  /^diff\..+\.(xfuncname|funcname|wordregex|binary)$/,
  /^merge\..+\.name$/,
  /^submodule\..+\.(url|active|branch|shallow|ignore|fetchrecursesubmodules)$/,
  /^submodule\.(active|recurse|fetchjobs)$/,
  /^http\.(.+\.)?extraheader$/,
  /^http\.(postbuffer|version|lowspeedlimit|lowspeedtime|maxrequests)$/,
  /^url\..+\.(insteadof|pushinsteadof)$/,
  /^safe\.(barerepository|directory)$/,
  /^credential\.interactive$/,
  /^lfs\.(repositoryformatversion|url)$/,
  /^lfs\..+\.(access|locksverify)$/,
  /^include\.path$/,
  /^includeif\.gitdir(\/i)?:.+\.path$/,
];
export const allowed = (key) => ALLOWED.some((re) => re.test(key.toLowerCase()));

// git's settings as GIT_CONFIG_PARAMETERS holds them, read as git reads them: each a quoted 'key=value', or a quoted
// key, "=" and a quoted value, a ' written '\''; null where the text is out of that form, which git refuses too.
export function parameters(text) {
  const out = [];
  let i = 0;
  const quoted = () => {
    if (text[i] !== "'") return null;
    let s = "";
    for (i++; ;) {
      const j = text.indexOf("'", i);
      if (j < 0) return null;
      s += text.slice(i, j);
      i = j + 1;
      if (!text.startsWith("\\''", i)) return s;
      s += "'";
      i += 3;
    }
  };
  for (;;) {
    while (/\s/u.test(text[i] ?? "")) i++;
    if (i >= text.length) return out;
    const a = quoted();
    if (a === null) return null;
    if (text[i] === "=") {
      i++;
      const b = quoted();
      if (b === null) return null;
      out.push([a, b]);
    } else
      out.push(
        a.includes("=") ? [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)] : [a, null],
      );
  }
}
const quote = (s) => `'${s.replaceAll("'", "'\\''")}'`;

// What gitEnv gives git besides SAFE: no transport but git's own (a remote's address "<x>::..." starts the program
// git-remote-<x>), the local one kept to what git allows by default.
export const TRANSPORTS = Object.freeze([
  "-c",
  "protocol.allow=never",
  ...["http", "https", "ssh", "git"].flatMap((t) => ["-c", `protocol.${t}.allow=always`]),
  "-c",
  "protocol.file.allow=user",
]);

// The environment every git a core script starts runs with: `env` without the variables that name a program for git
// (runs), with the system's and the user's settings files off, git's editor and pager set to run nothing and no
// prompt for a sign-in, the caller's own settings (GIT_CONFIG_PARAMETERS and GIT_CONFIG_COUNT's) kept where allowed and
// dropped where not (and where `settings` give the same, so given twice it is the same), and `settings` after them
// (guardedEnv), SAFE's and TRANSPORTS' by default. What it keeps the caller gives on purpose: an address rewrite, a
// sign-in's header, git's variables that name a repository.
export function gitEnv(env = process.env, settings = [...SAFE, ...TRANSPORTS]) {
  const out = {};
  for (const [name, value] of Object.entries(env))
    if (!runs.test(name) && !/^GIT_CONFIG_(COUNT|KEY_\d+|VALUE_\d+|PARAMETERS)$/u.test(name))
      out[name] = value;
  if (env.GIT_CONFIG_COUNT !== undefined && /^(0|[1-9][0-9]{0,5})$/u.test(env.GIT_CONFIG_COUNT)) {
    let n = 0;
    for (let i = 0; i < Number(env.GIT_CONFIG_COUNT); i++) {
      const key = env[`GIT_CONFIG_KEY_${i}`];
      if (key === undefined || !allowed(key)) continue;
      out[`GIT_CONFIG_KEY_${n}`] = key;
      out[`GIT_CONFIG_VALUE_${n}`] = env[`GIT_CONFIG_VALUE_${i}`] ?? "";
      n++;
    }
    out.GIT_CONFIG_COUNT = String(n);
  }
  const held = parameters(env.GIT_CONFIG_PARAMETERS ?? "") ?? [];
  const giving = new Set(settings.filter((_, i) => i % 2));
  const kept = held
    .filter(([key, value]) => allowed(key) && !giving.has(value === null ? key : `${key}=${value}`))
    .map(([key, value]) => quote(value === null ? key : `${key}=${value}`))
    .join(" ");
  if (kept) out.GIT_CONFIG_PARAMETERS = kept;
  Object.assign(out, {
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: NULL_DEVICE,
    GIT_EDITOR: ":",
    GIT_PAGER: "cat",
    GIT_TERMINAL_PROMPT: "0",
  });
  return guardedEnv(out, settings);
}

// The settings of a repository's own files that are not allowed, and of a file the caller's settings include (git's
// scope "command", from a file), from what `git config --list --null --show-scope --show-origin` prints there (scope,
// origin and "key\nvalue", each ended by a NUL): each { key, origin }.
export function refusedSettings(listing) {
  const parts = listing.split("\0"),
    out = [];
  for (let i = 0; i + 2 < parts.length; i += 3) {
    const [scope, origin, entry] = parts.slice(i, i + 3),
      key = entry.split("\n")[0];
    if (
      (scope === "local" ||
        scope === "worktree" ||
        (scope === "command" && origin.startsWith("file:"))) &&
      !allowed(key)
    )
      out.push({ key, origin: origin.replace(/^file:/u, "") });
  }
  return out;
}

// What stops git in a folder, from the listing of its repository's own settings: each outside the list; a listing that
// failed or could not be read whole (git's failure, a signal, its output past the buffer), since then none is known;
// and nothing where git could not be started there at all (no such folder, no git), the call left to fail as it would.
// `within`, where given, is the folder git was to start in, `where` a submodule there that git may enter.
export function stopped(r, where, within) {
  if (r.error?.code === "ENOENT") return "";
  const whose = within ? `a submodule git may enter there (${where})` : "its repository";
  if (r.error || r.status !== 0)
    return own`git was not started in ${within ?? where}: git could not read ${whose}'s own settings (${r.error ? `its listing failed: ${r.error.code ?? r.error.message}` : `it ended with ${r.status ?? r.signal}`}). Mend: mend what git says when run ${within ? `in ${where}` : "there"}, then run this again`;
  const refused = refusedSettings(r.stdout);
  return refused.length
    ? own`git was not started in ${within ?? where}: ${whose}'s own settings, or a file the caller's settings include, hold ${refused.map((s) => `${s.key} (in ${s.origin})`).join(", ")}, which may name a program for git to run. Mend: remove each ${within ? `in ${where}` : "there"} (\`git config --local --unset-all <key>\`, or the line in the file named) and run this again; where the core should allow one, report it to the core`
    : "";
}

// The guard of a script's whole process, at its start: none of git's variables that point it elsewhere, and its
// environment as gitEnv gives it, so every git it runs, its own, that of each module it reads through and that of each
// program it starts, which inherits the environment, lands in the folder it names, with no program of the caller's
// environment or of the user's or the system's settings to run, core.fsmonitor off and no hooks. A repository's own
// settings are held where git is started (git-entry.mjs). Once a process: a second call changes nothing.
let processGuarded = false;
export function guardProcess() {
  if (processGuarded) return;
  processGuarded = true;
  for (const name of Object.keys(process.env)) if (elsewhere.test(name)) delete process.env[name];
  const env = gitEnv(process.env);
  for (const name of Object.keys(process.env)) if (!(name in env)) delete process.env[name];
  Object.assign(process.env, env);
}
