// One verdict (#1081): whether a project holds the core whole and wired, read by what already reads each part, each
// through its own script and none written twice: the copy against its pin (copy-tree.mjs, as core.yml compares it), the
// pointers (pointers.mjs), the steps (steps.mjs), the comparison with a fresh start (fresh.mjs), the checks that read
// nothing (read-nothing.mjs, through steps.mjs), the manifest against the modules (manifest-reads.mjs) and, on a sync's
// branch, whether the sync is pure (pure-sync.mjs, run from the core's side as its merger runs it: the release it moves
// to, or the core's main). It prints one line first, `attached: yes`, or `attached: no` with how many things stand in
// the way, then each with its mend; a step only the project's owner can take, a step that is the project's agents' own
// work (the reading of the project against the core, whole or for the rules changed; #1113), and the wording of an
// issue form beside a fresh start, are listed apart, standing in the way of nothing (the core's part of AGENTS.md and CLAUDE.md,
// which the sync writes, stands in the way where it differs); and what it could not read, and the checks that
// read nothing here, it says, counted neither way. It
// reports and fails nothing (core-changes/projects.md of the core, "Nothing locks a project"), and each part keeps its own check where
// it stands. The sync prints its line at its end (sync.mjs, beside this file). Reads only, and writes nothing in the
// project. On a sync's branch whose head is not shown to come from the project's own repository (own-head.mjs), it
// runs nothing of the sync's. Git, tar, gh where it and pure-sync.mjs ask of the head and whose account holds the repository, and
// Node's own modules.
//
//   node core/scripts/attached.mjs                    from a project's root: the line, then what stands in the way
//   node core/scripts/attached.mjs --line             the line alone
//   node core/scripts/attached.mjs --fetched <dir>    with the core already fetched into the bare repository <dir>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { copyTree } from "./copy-tree.mjs";
import { CORE } from "./core-address.mjs";
import { MANIFEST, readCore } from "./core-path.mjs";
import { readOwn } from "./own-read.mjs";
import { differences, fresh, kind, mendOf } from "./fresh.mjs";
import { projectNotes } from "./manifest-reads.mjs";
import { headFrom } from "./own-head.mjs";
import { saidOf } from "./read-nothing.mjs";
import { fetchCore, followsOf, hostSaid, inBare, past, releasesIn, untar } from "./releases.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { started } from "./started.mjs";
import { copyRefused, outside } from "./copy-runs.mjs";
import { plain, shown } from "./step-checks.mjs";
import { unmarked } from "./packages.mjs";
import { notDone, project } from "./steps.mjs";
import { lookOnlyOnPath } from "./workflow-run.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

// (git and gh, started here in a clone whose head may be another's, are looked for on the PATH alone, before
// anything runs: workflow-run.mjs)
lookOnlyOnPath();

const HERE = path.dirname(fileURLToPath(import.meta.url));
const git = (root, args, env = process.env, input) =>
  gitExec(args, {
    cwd: root,
    env,
    input,
    encoding: "utf8",
    stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    maxBuffer: 1 << 28,
  }).trim();
const firstLine = (text) =>
  String(text ?? "")
    .trim()
    .split("\n")
    .filter(Boolean)
    .at(-1) ?? "it said nothing";

// The copy's entries as they stand in the working folder, as a commit of it would hold them, by path from the copy:
// each tracked or new file not ignored, its blob's id as git would store it (hash-object, which writes nothing, runs
// the same filters a commit does: line endings above all), every file's mode 100644 as copy-tree.mjs says.
function working(root, at) {
  const out = new Map(),
    files = [];
  const listed = git(root, [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    at.slice(0, -1),
  ])
    .split("\0")
    .filter(Boolean);
  const staged = new Map(
    git(root, ["ls-files", "-z", "-s", "--", at.slice(0, -1)])
      .split("\0")
      .filter(Boolean)
      .map((e) => [e.slice(e.indexOf("\t") + 1), e.split(" ")]),
  );
  for (const f of new Set(listed)) {
    let stat;
    try {
      stat = fs.lstatSync(path.join(root, f));
    } catch {
      continue;
    } // (a tracked file taken away: missing)
    const key = f.slice(at.length);
    if (stat.isSymbolicLink())
      out.set(
        key,
        `120000 blob ${git(root, ["hash-object", "--no-filters", "--stdin"], process.env, fs.readlinkSync(path.join(root, f)))}`,
      );
    else if (stat.isFile()) files.push(f);
    else if (staged.get(f)?.[0] === "160000") out.set(key, `160000 commit ${staged.get(f)[1]}`);
  }
  // (a name with a line's end in it cannot be given one to a line: hashed alone)
  const plainNames = files.filter((f) => !/[\r\n]/u.test(f));
  const ids = plainNames.length
    ? git(root, ["hash-object", "--stdin-paths"], process.env, `${plainNames.join("\n")}\n`).split(
        "\n",
      )
    : [];
  plainNames.forEach((f, i) => out.set(f.slice(at.length), `100644 blob ${ids[i]}`));
  for (const f of files.filter((f) => /[\r\n]/u.test(f)))
    out.set(f.slice(at.length), `100644 blob ${git(root, ["hash-object", "--", f])}`);
  return out;
}

// The core's tree at the pin, as the copy must be (copy-tree.mjs), by the same keys.
const pinned = (pin, bare) =>
  new Map(
    inBare(bare, ["ls-tree", "-r", "-z", "--full-tree", copyTree(pin, bare)], {
      maxBuffer: 1 << 26,
    })
      .split("\0")
      .filter(Boolean)
      .map((e) => [
        e.slice(e.indexOf("\t") + 1),
        e.slice(0, e.indexOf("\t")).replace(/^100755 blob /u, "100644 blob "),
      ]),
  );

// The copy against its pin: in the way where the line is wrong, the pin is no commit of the core's main, or the copy
// differs from the core's tree there, entry by entry by git's ids and types as copy-tree.mjs compares (and says why).
function copyAgainstPin(root, bare, why, said) {
  const line = readCore(readOwn(path.join(root, MANIFEST), { root }));
  if (line.wrong) return said.way("the manifest", line.wrong);
  if (line.form === "carried")
    return said.unread(
      "the copy",
      `the core is carried by ${line.library}, whose own repository holds it to its pin (core.yml there)`,
    );
  if (!bare)
    return said.unread(
      "the copy",
      `the core could not be fetched${why}, so the copy was not compared with it`,
    );
  if (!past(line.pin, "refs/heads/main", bare))
    return said.way(
      "the copy",
      own`${MANIFEST} pins ${line.pin}, which is no commit of the core's main. Mend: sync to a commit of it, \`node ${line.path}scripts/sync.mjs\``,
    );
  if (!fs.existsSync(path.join(root, line.path)))
    return said.way(
      "the copy",
      own`${line.path} is not there. Mend: run the sync from a clone of the core (\`node <the clone>/scripts/sync.mjs\`), which writes the copy whole at the manifest's pin`,
    );
  const want = pinned(line.pin, bare),
    have = working(root, line.path);
  const off = [...new Set([...want.keys(), ...have.keys()])]
    .filter((f) => want.get(f) !== have.get(f))
    .sort()
    .map(
      (f) =>
        `${line.path}${f} ${!have.has(f) ? "is missing" : !want.has(f) ? "is not the core's" : "is changed"}`,
    );
  if (!off.length) return true;
  said.way(
    "the copy",
    own`${line.path} differs from the core at its pin ${line.pin.slice(0, 7)}: ${off.slice(0, 10).join("; ")}${off.length > 10 ? `; and ${off.length - 10} more` : ""}. Mend: take back each change to the copy (\`git checkout HEAD -- ${line.path}\` where the last commit holds it whole), or delete ${line.path} and run the sync from a clone of the core (\`node <the clone>/scripts/sync.mjs\`), which writes it whole at the pin; a change the project needs goes to the core as an issue`,
  );
}

// The pointers, as pointers.mjs reads them in a project: each that fails, and each it lists as leading nowhere. (The
// copy's pointers.mjs runs only where it lies in the project and was found whole at its pin, or where copy-runs.mjs
// lets it run: one run from a clone never runs a copy that was changed.)
function pointers(root, at, whole, said) {
  // (the copy's scripts folder by its real place, which node is then given, so it runs the file judged here and never
  // reads the links on its way again)
  const refused =
    outside(root, at) ??
    (whole
      ? null
      : copyRefused(
          root,
          at,
          `run this from the project's copy, \`node ${shown(at)}scripts/attached.mjs\`, or put the copy back whole at its pin: take back each change to it, or delete it and run the sync from a clone of the core (\`node <the clone>/scripts/sync.mjs\`)`,
        ));
  if (refused)
    return said.unread(
      "the pointers",
      `${whole ? "" : `${shown(at)} was not found whole at its pin; `}${refused}`,
    );
  const scripts = fs.realpathSync.native(path.join(root, at, "scripts"));
  const r = spawnSync(process.execPath, [path.join(scripts, "pointers.mjs")], {
    cwd: root,
    env: { ...process.env, POINTERS_BASE: "" },
    encoding: "utf8",
    timeout: 600000,
    maxBuffer: 1 << 26,
  });
  const lines = `${r.stdout ?? ""}\n${r.stderr ?? ""}`
    .split("\n")
    .map((l) => unmarked(l).replace(/^::warning::/u, ""));
  const notRun = lines.find((l) => l.startsWith("The pointer check did not run:"));
  if (notRun) return said.unread("the pointers", notRun);
  const fails = lines.filter((l) => l.startsWith("FAIL: "));
  if (r.status !== 0 && !fails.length)
    return said.unread(
      "the pointers",
      `${shown(`${at}scripts/pointers.mjs`)} stopped: ${firstLine(r.stderr || r.stdout)}`,
    );
  for (const l of fails) said.way("a pointer", l.slice("FAIL: ".length));
  for (const l of lines.filter((l) =>
    /^note a broken pointer in an agent tool's file: |^note .*\(read, and not found: /u.test(l),
  ))
    said.way(
      "a pointer",
      own`${l.slice("note ".length).replace(/ \((the pull request's base held it|with no base to read against)[^()]*\)$/u, "")}. Mend: point it at the file, heading or numbered point that holds what it means, or take it out where that is gone`,
    );
}

// The steps not done (steps.mjs): the owner's advised, the project's agents' own work said, each in the way of nothing,
// one whose check could not read the project not counted; and the
// checks that read nothing here (read-nothing.mjs), said and not counted.
function steps(root, said) {
  const missed = notDone(root);
  for (const m of missed) {
    if (m.unread) said.unread(`the step "${m.lead}"`, m.mend);
    else if (m.owner) said.owner(`${m.lead}: ${m.mend}`);
    else if (m.work) said.work(`${m.lead}: ${m.mend}`);
    else said.way(`the step "${m.lead}"`, m.mend);
  }
  if (missed.unread?.length)
    said.unread(
      "the steps",
      `files past what a step reads, which a step may have read as missing: ${missed.unread.join(", ")}`,
    );
  if (missed.nothing === null) said.unread("the checks that read nothing", missed.nothingWhy);
  else
    for (const l of saidOf(missed.nothing ?? [], missed.copy).filter((l) => l.startsWith("- ")))
      said.nothing(l.slice(2));
}

// The differences from a fresh start (fresh.mjs), each one the manifest does not declare: what wires the core counts,
// the core's part of AGENTS.md and CLAUDE.md among it (#1361, points 27 and 28), each with the mend fresh.mjs gives it.
function freshStart(root, said) {
  const p = project(root),
    k = kind(p);
  if (k.unread) return said.unread("a fresh start", `not compared, since ${k.unread}`);
  for (const d of differences(p, fresh(p, undefined, { k }))) {
    const mend = mendOf(d);
    // (one it could not compare, its packages not installed say, it names so: not read, counted neither way)
    if (/^[^:]*\bnot (compared|read)\b/u.test(d)) said.unread("a fresh start", d);
    // (the core's part of AGENTS.md or CLAUDE.md, which the one process writes between its marks, and a pointer outside
    // it: each its own mend, never a declaration that would stop the sync writing the part)
    else if (mend)
      said.way(
        "beside a fresh start",
        own`${d}${/: (lacks|still holds|differs in) the line /u.test(d) ? ", in the core's part of the file" : ""}. Mend: ${mend}`,
      );
    // (the wording of an issue form, its paragraphs, which an earlier kit wrote otherwise and the project keeps
    // as its own: advised, counted neither way; a file, a workflow's or the hooks' line and a config's key wire the core,
    // and count)
    else if (
      /: (lacks the paragraph |still holds )/u.test(d) &&
      !d
        .split(/[\n\r\u2028\u2029]/u)
        .some(
          (l) =>
            l.includes(": lacks ") &&
            /\bthe (?:line|key) /u.test(l.slice(l.indexOf(": lacks ") + ": lacks ".length)),
        )
    )
      said.wording(d);
    else
      said.way(
        "beside a fresh start",
        own`${d}. Mend: make it as the starter kit writes it, or declare it in ${MANIFEST}'s "Differences", on the owner's word, by a line that quotes the file's path`,
      );
  }
}

// Whether the head is a sync's: a branch whose manifest pins another commit than the project's main does.
function syncBranch(root) {
  const pinAt = (rev) => {
    try {
      return readCore(git(root, ["show", `${rev}:${MANIFEST}`])).pin ?? null;
    } catch {
      return null;
    }
  };
  const main = ["refs/heads/main", "refs/remotes/origin/main"].find((ref) => {
    try {
      git(root, ["rev-parse", "--verify", "-q", ref]);
      return true;
    } catch {
      return false;
    }
  });
  if (!main) return null;
  const head = pinAt("HEAD"),
    base = pinAt(main);
  return head &&
    base &&
    head !== base &&
    git(root, ["rev-parse", "HEAD"]) !== git(root, ["rev-parse", main])
    ? { pin: head, main }
    : null;
}

// The commit of the core whose pure-sync.mjs reads the sync moving to `pin`: the release it moves to, where the project
// follows the releases, or the core's main, where it follows main, as pure-sync.mjs's header says; null, said, where
// none may run. (Only what the project's main follows runs: where that cannot be read, or the sync's branch changes it,
// nothing, and a project that follows the releases never runs the core's main, whose newest commit may be no release;
// a commit past the newest release, as a trial syncs to, is said and counted neither way.)
export function sideOf(root, at, bare, { pin, main }, said) {
  const host = hostSaid(() => {}),
    of = (rev) => followsOf(git(root, ["show", `${rev}:${MANIFEST}`]), host);
  const follows = of(main);
  if (follows !== null && of("HEAD") !== follows)
    return (
      said.way(
        "the sync",
        own`it changes what the project follows (${MANIFEST}'s row *follows*), which a sync does not, so pure-sync.mjs was not run. Mend: keep the row as main holds it, and change it in a pull request of its own, on the owner's word`,
      ),
      null
    );
  if (follows === null)
    return (
      said.unread(
        "the sync",
        "whether the project follows the core's main or its releases could not be read (its manifest's row *follows*, or whose account holds it), so pure-sync.mjs was not run",
      ),
      null
    );
  if (follows === "main") return inBare(bare, ["rev-parse", "refs/heads/main"]).trim();
  const releases = releasesIn(bare);
  if (releases.some((r) => r.sha === pin)) return pin;
  // (a commit of main past the newest release is the one a release's trial syncs to, before it is cut: #1245, point 7)
  if (past(pin, "refs/heads/main", bare) && (!releases.length || past(releases[0].sha, pin, bare)))
    return (
      said.unread(
        "the sync",
        `it moves the copy to ${pin.slice(0, 7)}, a commit of the core's main past its newest release, not yet a release: in a release's trial on a copy of a project (the core's core-changes/releases.md, "Each release is tried on a real project first") the trial asks its own reading, \`node <a clone of the core at ${pin.slice(0, 7)}>/scripts/pure-sync.mjs --trial ${pin}\` (#1261), which proves no merge, and nothing else is to be done; elsewhere, sync to the newest release, \`node ${at}scripts/sync.mjs\` with no commit named. pure-sync.mjs was not run`,
      ),
      null
    );
  return (
    said.way(
      "the sync",
      own`it moves the copy to ${pin.slice(0, 7)}, which is no release of the core, and the project follows the releases. Mend: sync to the newest release, \`node ${at}scripts/sync.mjs\` with no commit named`,
    ),
    null
  );
}

// The core at `side`, unpacked into `dir`, its packages installed by its own install script from its own lock files,
// never taken from beside the copy, whose folders a branch can fill; true where that install passed. (What it then
// finds is a report, never floor rule 8's proof, which pure-sync.mjs gives run from the core's own checkout.)
function unpack(bare, side, dir) {
  fs.mkdirSync(dir);
  untar(dir, inBare(bare, ["archive", side], { encoding: "buffer", maxBuffer: 1 << 28 }));
  return (
    spawnSync(process.execPath, [path.join(dir, "scripts", "install.mjs"), "all"], {
      cwd: dir,
      encoding: "utf8",
      timeout: 600000,
    }).status === 0
  );
}

// On a sync's branch, pure-sync.mjs from the core's side (sideOf), each line it finds not pure in the way.
function pureSync(root, at, bare, why, tmp, said) {
  const sync = syncBranch(root);
  if (!sync) return;
  // (a head shown to come from the repository itself, before the core's side is unpacked or anything run: own-head.mjs)
  const seen = headFrom(git(root, ["rev-parse", "HEAD"]), root);
  if (!seen.own)
    return seen.foreign ? said.way("the sync", seen.why) : said.unread("the sync", seen.why);
  if (!bare)
    return said.unread(
      "the sync",
      `the core could not be fetched${why}, so pure-sync.mjs was not run from the core's side`,
    );
  const side = sideOf(root, at, bare, sync, said);
  if (!side) return;
  const dir = path.join(tmp, "side");
  // (the installer's own words left out, as the sync leaves them out: a line of them can name a path on this machine)
  if (!unpack(bare, side, dir))
    return said.unread(
      "the sync",
      own`the core's side, ${side.slice(0, 7)}, could not install its packages (its scripts/install.mjs stopped or ran past ten minutes), so pure-sync.mjs was not run from it. Mend: run this again; where it stops again, run that install in a clone of the core at ${side.slice(0, 7)}, \`node <the clone>/scripts/install.mjs all\`, which says why`,
    );
  const r = spawnSync(process.execPath, [path.join(dir, "scripts", "pure-sync.mjs")], {
    cwd: root,
    encoding: "utf8",
    timeout: 600000,
    maxBuffer: 1 << 26,
  });
  if (r.status === 0) return;
  const notPure = String(r.stdout ?? "")
    .split("\n")
    .filter((l) => l.startsWith("  NOT PURE "))
    .map((l) => l.slice("  NOT PURE ".length));
  if (!notPure.length)
    return said.unread(
      "the sync",
      `pure-sync.mjs from the core's side stopped: ${plain(firstLine(r.stderr || r.stdout), root)}`,
    );
  for (const f of notPure)
    said.way(
      "the sync",
      own`not pure: ${f}. Mend: take out of the sync's pull request what is not the copy, its pins or what the one process writes, and make it in a pull request of its own`,
    );
}

// Each part read, none stopping another: a part that throws is said not read.
export function attached(root, { fetched = null } = {}) {
  const found = { way: [], owner: [], work: [], wording: [], unread: [], nothing: [] };
  const said = {
    way: (part, what) => {
      found.way.push(`${part}: ${what}`);
    },
    owner: (what) => {
      found.owner.push(what);
    },
    work: (what) => {
      found.work.push(what);
    },
    wording: (what) => {
      found.wording.push(what);
    },
    unread: (part, what) => {
      found.unread.push(`${part}: ${what}`);
    },
    nothing: (what) => {
      found.nothing.push(what);
    },
  };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "core-attached-"));
  try {
    // (one already fetched is read where it stands: nothing here writes to it)
    let bare = fetched ?? path.join(tmp, "core"),
      why = "";
    if (!fetched) {
      try {
        fs.mkdirSync(bare);
        fetchCore(bare);
      } catch (e) {
        bare = null;
        why = ` (${plain(firstLine(e.stderr || e.message), root)})`;
      }
    }
    const at = readCore(readOwn(path.join(root, MANIFEST), { root })).path ?? "core/";
    let whole = false;
    const parts = [
      [
        "the copy",
        () => {
          whole = copyAgainstPin(root, bare, why, said) === true;
        },
      ],
      ["the pointers", () => pointers(root, at, whole, said)],
      ["the steps", () => steps(root, said)],
      ["a fresh start", () => freshStart(root, said)],
      [
        "the manifest",
        () => projectNotes(root, path.join(root, at)).forEach((n) => said.way("the manifest", n)),
      ],
      ["the sync", () => pureSync(root, at, bare, why, tmp, said)],
    ];
    for (const [part, read] of parts) {
      try {
        read();
      } catch (e) {
        said.unread(part, `it could not be read (${plain(firstLine(e.message), root)})`);
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return found;
}

export function verdict(found) {
  return found.way.length
    ? `attached: no, ${found.way.length} thing${found.way.length === 1 ? "" : "s"} in the way`
    : "attached: yes";
}

export function report(found) {
  const list = (head, items) => (items.length ? [head, ...items.map((i) => `- ${i}`)] : []);
  return [
    verdict(found),
    ...list("In the way, each with its mend:", found.way),
    ...list("The owner's to take, advised, in the way of nothing:", found.owner),
    ...list(
      "The project's agents' to take, each a task of its own, in the way of nothing:",
      found.work,
    ),
    ...list(
      "Wording beside a fresh start, the project's own to bring to the starter kit's or declare, advised, in the way of nothing:",
      found.wording,
    ),
    ...list(
      `Not read, so counted neither way (${CORE}'s checks that read them say why where they run):`,
      found.unread,
    ),
    ...list(
      "Read nothing here, so the rules they hold are held by nothing here, counted neither way:",
      found.nothing,
    ),
  ].join("\n");
}

if (started(import.meta.url)) {
  const at = process.argv.indexOf("--fetched");
  try {
    const found = attached(process.cwd(), {
      fetched: at < 0 ? null : path.resolve(process.argv[at + 1]),
    });
    console.log(process.argv.includes("--line") ? verdict(found) : report(found));
  } catch (e) {
    console.error(
      own`FAIL: whether the core is attached could not be read (${plain(e.message)}). Mend: run it from the project's root, beside ${MANIFEST}, as node ${path.relative(process.cwd(), HERE) || "."}/attached.mjs`,
    );
    process.exitCode = 1;
  }
}
