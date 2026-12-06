// What a job of the core's own workflows holds while it runs code the core did not write (floor rule 18, "Where agents
// hold sign-ins"; floor/topics/workflows.md, rule 2: the fewest permissions; tasks/hosts.md: the change's own code runs
// "where no sign-in or key is held"). What fails:
// - a job that checks out the change of a pull request (on a pull request's events, its own or its callers', any
//   checkout but the default branch's; on any other, one whose reference is an expression but the default branch's or
//   the run's own, or whose reference or repository names a pull request's head) and holds a secret or a permission
//   that writes, save a job of HOLDS_BESIDE_CHANGE, each with why none of the change's code runs beside what it holds;
// - a job that clones or runs a project's own code (CLONES_PROJECT, RUNS_PROJECT) and holds anything, save one of
//   RUNS_PROJECT_IN at the reviewed form its hash pins, since no reading of a script's text can say all it does. Beside
//   the pin, the reasons a reviewer reads: the code runs alone on its line under `sudo -u <user> -- env -i`, reading no
//   variable but PATH and its step's own, which are literals or a matrix's values; the user made by a plain useradd;
//   sudo in no other line but the try's folder made and given to that user; no group, sudoers, setuid or setgid bit,
//   capability or container socket touched; the runner's home closed by the first command of a step that always runs,
//   and kept so; the clone alone in its step, and after it nothing but the user's setup and the switch; no secret in the
//   step's, job's or workflow's environment, and no permission that writes;
// - a job of RUNS_PROJECT_IN that no longer clones and runs a project's code by those names, and a merge key (<<), which
//   the core's YAML reader does not resolve.
// What it leaves to reviews: a project's code taken or run by a name the check does not read, in a job not pinned, and
// what the core's scripts a pinned job runs do, the pin holding the workflow's form alone.
// It reads the core's own workflows (.github/workflows/) and the starter kit's calls (setup/template/workflows/), which
// say on what events and with what permissions a project starts each workflow of the core's. This repository only; no
// project runs it. Reads only; Node's own modules and the YAML package the core installs (parse-yaml.mjs).
//
//   node scripts/job-holds.mjs
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CORE } from "./core-address.mjs";
import { BARE } from "./daily-try.mjs"; // (the names of a sign-in, which the daily try keeps out of a project's environment)
import { asText } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { readOwn } from "./own-read.mjs";
import { own } from "./own-mend.mjs";
import { parseYaml } from "./parse-yaml.mjs";

// The core's entries that run a project's own code: its checks as a pipeline runs them (check.mjs), and the daily
// try's run of one project (daily-try.mjs --run).
// (as /start.*then/u tests a text, each line read once from the first place start holds in it: the line's rest, and
// the next line where then opens on the line's end)
const thenOnLine = (start, then) => ({
  test: (c) => {
    const lines = String(c).split(/(?<=[\n\r\u2028\u2029])/u);
    return lines.some((l, k) => {
      const m = start.exec(l),
        from = m ? m.index + m[0].length : 0,
        h = m && then.exec(l.slice(from) + (lines[k + 1] ?? ""));
      return !!h && h.index < l.length - from;
    });
  },
});
const DAILY_TRY = /(?:^|[\s/"'])daily-try\.mjs\b/u;
export const RUNS_PROJECT = [/(?:^|[\s/"'])check\.mjs\b/u, thenOnLine(DAILY_TRY, /\s--run\b/u)];
// The entry that brings a project's code into a job: from it on, nothing runs as the runner's own user.
export const CLONES_PROJECT = thenOnLine(DAILY_TRY, /\s--clone\b/u);
// The jobs that run a project's code where they hold something, each with the sha256 of its reviewed form (pinOf), which
// must keep doing so by the names above, so that a rename cannot take one out of the check's reading.
export const RUNS_PROJECT_IN = {
  "own-look.yml/try": "1d3786144cf4b002c0c2f7cbe9976170b84930a594c70b75e6f4a94d2cbaa014",
};

// Each job that holds something beside a checkout of the change, by "<file>/<job>", with why none of the change's code
// runs where it holds it; one listed that no longer does so fails, so the list holds no stale entry.
export const HOLDS_BESIDE_CHANGE = {
  "codeql.yml/analyze":
    "it writes its findings (security-events: write); CodeQL reads the change with no build (build-mode: none), so none of its code runs",
  "personal-terms.yml/check":
    "it matches the personal terms (PERSONAL_TERMS) against the change, with a scanner pinned by its sums and git, which read the change as text",
  "own-model-checks.yml/ask":
    "it asks a model (MODEL_CHECK_KEY) with the base's scripts, taken from git into a folder of their own, and reads the change by git's diff as text",
};

// The events on which a workflow runs the change of a pull request.
const CHANGE_EVENTS = new Set(["pull_request", "pull_request_target", "merge_group"]);
const DEFAULT_BRANCH = /^\$\{\{\s*github\.event\.repository\.default_branch\s*\}\}$/u;
// (off a pull request's events, the references that are the run's own: any other expression may name the change)
const OWN_REF = /^\$\{\{\s*github\.(?:event\.repository\.default_branch|sha|ref)\s*\}\}$/u;
// A reference or repository that names a pull request's head, on whatever event.
const HEAD =
  /pull_request|workflow_run|head_sha|head\.sha|head_ref|head\.ref|head\.repo|merge_commit_sha|issue\.number|refs\/pull\/|(?:^|\/)pull\//u;
const CALL = /uses:\s*(?:\{\{core\}\}|\.)\/\.github\/workflows\/([\w.-]+\.ya?ml)/gu;
const CALLED = /\.github\/workflows\/([\w.-]+\.ya?ml)/u;
// The runner's home closed, and a later command that may open it again.
const CLOSE = /^chmod\s+0?7[05]0\s+(?:"\$HOME"|\$HOME|~)$/u;
const OPEN = thenOnLine(
  /\b(?:chmod|chown|chgrp|setfacl)\b/u,
  /\$HOME|\$\{HOME\}|~|\/home\/runner/u,
);
// What puts a user in a group, in sudoers or under another's id, or hands any user root by a file: a capability, the
// container daemon's socket, the defaults of a user made, or (a mode chmod sets, read word by word) a setuid or setgid bit.
const WIDENS =
  /\b(?:usermod|gpasswd|adduser|newgrp|visudo|setcap)\b|\/etc\/(?:group|gshadow|passwd|shadow|sudoers|default\/useradd|login\.defs|adduser\.conf)|docker\.sock/u;
const SET_ID = /^(?:[ugoa]*[+=][rwxXt]*s[rwxXt]*|0*[0-7]?[2-7][0-7]{3})$/u;
const widens = (c) =>
  WIDENS.test(c) || (/\bchmod\b/u.test(c) && c.split(/[\s,]+/u).some((w) => SET_ID.test(w)));
// The options a user switch may carry beside its user: a home set, and no prompt.
const SWITCH_OPTION = /^(?:-[Hn]+|--set-home|--non-interactive)$/u;
// A line of more than one command, or one that runs another inside it.
const MULTI = /;|&|\||\$\(|`|<\(|>\(/u;
// The try's folder made for the runner, the one sudo line beside the switch's user and the switch.
const INSTALL = /^sudo install -d -o "\$\(id -un\)" -m 755 (\/srv\/[\w.-]+)$/u;
// A step's environment value the switch may read: a literal, or a matrix's value.
const STEP_VALUE = /^(?!.*\$\{\{)|^\$\{\{\s*matrix\.[A-Za-z_][\w-]*\s*\}\}$/su;

const eventsOf = (wf) => {
  const on = wf.on;
  return new Set(typeof on === "string" ? [on] : Array.isArray(on) ? on : Object.keys(on ?? {}));
};
// (a script's lines, its comments and line continuations taken out, one command a line)
const commands = (run) =>
  String(run ?? "")
    .replace(/\\\r?\n/gu, " ")
    .split(/\r?\n/u)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
const runsProject = (c) => RUNS_PROJECT.some((re) => re.test(c));
const strings = (v) =>
  typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(strings) : [];
const mergeKey = (v) =>
  Boolean(v) &&
  typeof v === "object" &&
  (Object.hasOwn(v, "<<") || Object.values(v).some(mergeKey));

// What a job holds: the secrets its expressions or its workflow's environment name (a call's too, `inherit` among them;
// one named some other way, as toJSON(secrets), counted so) but the job's own token, and the permissions it is given
// that write, its own or else its workflow's; none set anywhere is the host's default, which may write, save in a called
// workflow, whose job is given its callers' (`granted`).
export function holds(job, wf, granted = []) {
  // (each value from its first expression to its end, so that a quoted "}}" inside an expression hides no reference)
  const exprs = strings([job, wf.env ?? null])
    .filter((s) => s.includes("${{"))
    .map((s) => s.slice(s.indexOf("${{")));
  const refs = exprs.flatMap((e) => [
    ...e.matchAll(/\bsecrets\b(?:\.([A-Za-z_][A-Za-z0-9_]*))?/gu),
  ]);
  const secrets = [
    ...new Set(refs.map((m) => m[1] ?? "secrets (indirect)").filter((s) => s !== "GITHUB_TOKEN")),
  ];
  if (job.secrets === "inherit") secrets.push("inherit");
  else if (job.secrets && typeof job.secrets === "object")
    for (const k of Object.keys(job.secrets)) if (!secrets.includes(k)) secrets.push(k);
  const perms = job.permissions ?? wf.permissions;
  const writes =
    perms === undefined
      ? eventsOf(wf).has("workflow_call")
        ? granted
        : ["the default token"]
      : typeof perms === "string"
        ? perms === "read-all"
          ? []
          : [perms]
        : Object.entries(perms ?? {})
            .filter(([, v]) => v === "write")
            .map(([k]) => `${k}: write`);
  return { secrets, writes, any: secrets.length > 0 || writes.length > 0 };
}

// Whether a job checks out the change: an actions/checkout of its own repository (any but one named in full as
// another's) whose reference or repository names a pull request's head, or, on a pull request's events, at any
// reference but the default branch's, and on any other, at one an expression gives but the run's own.
const otherRepository = (repo) =>
  /^[\w.-]+\/[\w.-]+$/u.test(repo) && repo.toLowerCase() !== CORE.toLowerCase();
export const checksOutChange = (job, onChange = true) =>
  (job.steps ?? []).some((s) => {
    if (!/^actions\/checkout@/u.test(String(s?.uses ?? ""))) return false;
    const repo = String(s.with?.repository ?? "").trim(),
      ref = String(s.with?.ref ?? "").trim();
    return (
      !otherRepository(repo) &&
      (HEAD.test(`${repo} ${ref}`) ||
        (onChange ? !DEFAULT_BRANCH.test(ref) : ref.includes("${{") && !OWN_REF.test(ref)))
    );
  });

// Whether a useradd makes `user` plainly: a home, a shell given by its path, its own group, and nothing else.
function plainUseradd(c, user) {
  const words = c.split(/\s+/u);
  if (words.shift() !== "sudo" || words.shift() !== "useradd" || words.pop() !== user) return false;
  for (let k = 0; k < words.length; k++) {
    if (/^(?:--create-home|-m|--user-group|-U)$/u.test(words[k])) continue;
    if (/^(?:--shell|-s)$/u.test(words[k]) && /^\/[\w/.-]+$/u.test(words[k + 1] ?? "")) {
      k++;
      continue;
    }
    return false;
  }
  return true;
}

// The user and what follows `env -i` of a line that starts `sudo [-H|-n] -u <user> [-H|-n] -- env -i`, read word by
// word; null for any other line, one that names another user or a group among them.
function userSwitch(c) {
  const w = c.split(/\s+/u),
    u = w.indexOf("-u"),
    d = w.indexOf("--");
  const options = [...w.slice(1, u), ...w.slice(u + 2, d)];
  if (
    w[0] !== "sudo" ||
    u < 1 ||
    d < u + 2 ||
    w[d + 1] !== "env" ||
    w[d + 2] !== "-i" ||
    !options.every((o) => SWITCH_OPTION.test(o))
  )
    return null;
  const user = w[u + 1];
  return /^[a-z_][a-z0-9_-]*$/u.test(user) ? { user, rest: w.slice(d + 3).join(" ") } : null;
}

// What keeps a project's code, run by the i-th step of `job` in workflow `wf`, from what the job holds (`h`): each
// fault, in words.
function isolation(job, i, wf, h) {
  const steps = job.steps ?? [],
    step = steps[i],
    found = [];
  if (h.writes.length) found.push(`its job may write (${h.writes.join(", ")})`);
  if (
    /\bsecrets\b|github\.token/u.test(
      JSON.stringify([step.env ?? null, job.env ?? null, wf.env ?? null]),
    )
  )
    found.push(
      "its step's environment, its job's or its workflow's names a secret or the job's token",
    );
  for (const [k, v] of Object.entries(step.env ?? {}))
    if (!STEP_VALUE.test(String(v)))
      found.push(`its step sets ${k} from an expression other than a matrix's value`);
  const lines = steps.flatMap((s, j) => commands(s.run).map((c) => ({ c, s, j })));
  const all = lines.map((l) => l.c),
    stepVars = Object.keys(step.env ?? {});
  if (all.some(widens))
    found.push(
      "the job puts a user in a group, in sudoers or under another's id, or hands any user root by a file",
    );
  lines.forEach(({ c, j }, at) => {
    if (j !== i || !runsProject(c)) return;
    // (what runs before it: the steps before, and its own step's lines before it)
    const before = lines.slice(0, at);
    // (a line of more than one command, or one that runs another inside it, cannot be read as one user switch)
    if (MULTI.test(c)) {
      found.push(
        "it stands in a line of more than one command (; & | $( or a backtick), which cannot be read as run under the user switch alone",
      );
      return;
    }
    const m = userSwitch(c);
    if (!m) {
      found.push(
        "it runs as the runner's own user, or without an empty environment (a line that starts sudo -u <a user of its own> ... -- env -i)",
      );
      return;
    }
    const { user, rest } = m;
    const passed = [...rest.matchAll(/(?:^|\s)([A-Za-z_][A-Za-z0-9_]*)=/gu)]
      .map((v) => v[1])
      .filter((n) => BARE.test(n));
    if (passed.length) found.push(`it passes ${passed.join(", ")} on to the code`);
    const read = [
      ...new Set([...c.matchAll(/\$\{?([A-Za-z_][A-Za-z0-9_]*)/gu)].map((v) => v[1])),
    ].filter((n) => n !== "PATH" && !stepVars.includes(n));
    if (read.length)
      found.push(
        `it reads ${read.map((n) => `$${n}`).join(", ")}, which neither is PATH nor is set by its own step`,
      );
    if (/\$\{\{/u.test(c)) found.push("it puts an expression into the code's environment");
    const made = before.filter(
      (b) => /^sudo\s+useradd\s/u.test(b.c) && b.c.split(/\s+/u).pop() === user,
    );
    if (!made.length) found.push(`no step before it makes the user ${user}`);
    else if (!made.every((b) => plainUseradd(b.c, user)))
      found.push(
        `it makes the user ${user} with an option other than a home, a shell and its own group`,
      );
    found.push(...homeClosed(steps, before));
  });
  return found;
}

// Whether the lines `before` a project's code close the runner's home by the first command of a step of `steps` that
// always runs, and keep it so: each fault, in words.
function homeClosed(steps, before) {
  const closed = before.map((b) => CLOSE.test(b.c)).lastIndexOf(true);
  if (closed < 0)
    return ['no step before it closes the runner\'s home to other users (chmod 750 "$HOME")'];
  const closer = steps[before[closed].j],
    found = [];
  if (
    closer.if !== undefined ||
    closer["continue-on-error"] !== undefined ||
    commands(closer.run)[0] !== before[closed].c
  )
    found.push(
      "the step that closes the runner's home may not run (if:, continue-on-error, or a command before the close)",
    );
  if (before.slice(closed + 1).some((b) => OPEN.test(b.c)))
    found.push(
      "a command after the runner's home is closed may open it again (chmod, chown or setfacl of $HOME)",
    );
  return found;
}

// Which of the lines sudo may stand in, in a job that runs a project's code, `c` is: the try's folder made, the switch's
// `user` made plainly and given that `folder`, or the switch; null for any other.
function sudoForm(c, user, folder) {
  if (INSTALL.test(c)) return "install";
  if (plainUseradd(c, user)) return "useradd";
  if (folder && c === `sudo chown -R ${user}:${user} ${folder}`) return "chown";
  return runsProject(c) && !MULTI.test(c) && userSwitch(c)?.user === user ? "switch" : null;
}

// The faults of a job of RUNS_PROJECT_IN beside its steps' isolation: sudo in a line other than those sudoForm reads;
// the clone beside another command in its step; after it, a line other than the user's setup and the switch, or an action.
function pinnedFaults(job) {
  const steps = job.steps ?? [],
    found = [];
  const lines = steps.flatMap((s, j) => commands(s?.run).map((c) => ({ c, j })));
  const user = lines.map((l) => runsProject(l.c) && userSwitch(l.c)?.user).find(Boolean);
  const folder = lines.map((l) => INSTALL.exec(l.c)?.[1]).find(Boolean);
  for (const { c, j } of lines)
    if (/\bsudo\b/u.test(c) && !sudoForm(c, user, folder))
      found.push(
        `step ${j + 1} runs sudo in a line other than the try's folder made, the switch's user made plainly and given that folder, and the switch`,
      );
  const at = lines.findIndex((l) => CLONES_PROJECT.test(l.c));
  if (at < 0) return found;
  if (commands(steps[lines[at].j].run).length > 1)
    found.push(`step ${lines[at].j + 1} runs a command beside the clone of a project's code`);
  for (const { c, j } of lines.slice(at + 1))
    if (!["useradd", "chown", "switch"].includes(sudoForm(c, user, folder)))
      found.push(
        `step ${j + 1} runs a command as the runner's own user after a project's code is cloned into the job, or more than one on a line`,
      );
  steps.forEach((s, j) => {
    if (j > lines[at].j && s.uses)
      found.push(`step ${j + 1} runs an action after a project's code is cloned into the job`);
  });
  return found;
}

// The sha256 of a job's form as read, with what its workflow gives every job: the job a pin of RUNS_PROJECT_IN holds.
// A step's action is read without its commit, whose update is reviewed as floor rule 17 says, so the routine update
// passes; a tag or branch in its place is read as written.
const unversioned = (job) =>
  Array.isArray(job?.steps)
    ? {
        ...job,
        steps: job.steps.map((s) =>
          typeof s?.uses === "string" ? { ...s, uses: s.uses.replace(/@[0-9a-f]{40}$/u, "") } : s,
        ),
      }
    : job;
export const pinOf = (job, wf) =>
  createHash("sha256")
    .update(
      JSON.stringify({
        job: unversioned(job),
        env: wf.env,
        permissions: wf.permissions,
        defaults: wf.defaults,
      }),
    )
    .digest("hex");

// The faults of one job, given its workflow, what its callers give it and whether it runs on a pull request's events;
// `seen` gathers each job that checks out the change and holds something.
function jobFaults(key, job, wf, granted, onChange, seen) {
  const found = [],
    h = holds(job, wf, granted);
  if (h.any && checksOutChange(job, onChange)) {
    seen.add(key);
    if (!(key in HOLDS_BESIDE_CHANGE))
      found.push(
        own`${key} checks out the change of a pull request and holds ${[...h.secrets.map((s) => `the secret ${s}`), ...h.writes].join(", ")}. Mend: give what it holds to a job of its own that checks out only the default branch, or, where none of the change's code runs there, list the job in HOLDS_BESIDE_CHANGE (scripts/job-holds.mjs) with why`,
      );
  }
  if (
    !h.any ||
    !(job.steps ?? []).some((s) =>
      commands(s?.run).some((c) => runsProject(c) || CLONES_PROJECT.test(c)),
    )
  )
    return found;
  const held = [...h.secrets, ...h.writes].join(", ");
  if (!(key in RUNS_PROJECT_IN))
    return [
      ...found,
      own`${key} runs a project's own code where it holds ${held}. Mend: run that code in a job that holds nothing, or keep it from what the job holds as own-look.yml's try does and pin the job in RUNS_PROJECT_IN (scripts/job-holds.mjs) once its reviewers have read it`,
    ];
  const pin = pinOf(job, wf);
  if (pin !== RUNS_PROJECT_IN[key])
    found.push(
      own`${key}, which runs a project's own code where it holds ${held}, is no longer the form its reviewers read (its hash now ${pin}). Mend: before that hash is written in RUNS_PROJECT_IN (scripts/job-holds.mjs), its reviewers check the user switch, its empty environment and its step's values (literals or a matrix's), the user in no group, the home closed first and kept so, sudo in no other line, and nothing after the clone but that setup and the switch`,
    );
  (job.steps ?? []).forEach((step, i) => {
    if (commands(step?.run).some(runsProject))
      for (const f of isolation(job, i, wf, h))
        found.push(
          own`${key}, step ${i + 1}, runs a project's own code where its job holds ${held}, and ${f}. Mend: run that code in a job that holds nothing, or keep it from what the job holds as the top of scripts/job-holds.mjs lists`,
        );
  });
  for (const f of pinnedFaults(job))
    found.push(
      own`${key}, which holds ${held}: ${f}. Mend: keep a project's code from what the job holds as the top of scripts/job-holds.mjs lists`,
    );
  return found;
}

// The faults of one workflow's text, as faults() reads them.
function workflowFaults(file, text, callers, grants, seen) {
  const found = [];
  let wf;
  try {
    wf = parseYaml(text);
  } catch (e) {
    return [
      ...found,
      own`${file} could not be read (${e.message}). Mend: write it as YAML the core's reader reads`,
    ];
  }
  if (mergeKey(wf))
    found.push(
      own`${file} uses a merge key (<<), which the core's YAML reader does not resolve, so what a job holds cannot be read. Mend: write the keys out in full`,
    );
  const on = eventsOf(wf),
    called = on.has("workflow_call");
  const events = called ? new Set([...on, ...(callers[file] ?? CHANGE_EVENTS)]) : on;
  const granted = called ? (grants[file] ?? (callers[file] ? [] : ["the default token"])) : [];
  const onChange = [...events].some((e) => CHANGE_EVENTS.has(e));
  for (const [id, job] of Object.entries(wf.jobs ?? {}))
    found.push(...jobFaults(`${file}/${id}`, job, wf, granted, onChange, seen));
  return found;
}

// Each job of RUNS_PROJECT_IN among `files` that no longer clones and runs a project's code by the names the check reads.
function stillRuns(files) {
  const found = [];
  for (const key of Object.keys(RUNS_PROJECT_IN)) {
    const [file, id] = key.split("/");
    if (!(file in files)) continue;
    let job;
    try {
      job = parseYaml(files[file]).jobs?.[id];
    } catch {
      continue;
    }
    const cs = (job?.steps ?? []).flatMap((s) => commands(s?.run));
    if (!cs.some(runsProject) || !cs.some((c) => CLONES_PROJECT.test(c)))
      found.push(
        own`${key} no longer clones and runs a project's code by a name the check reads (RUNS_PROJECT, CLONES_PROJECT), so what it holds beside that code is read no more. Mend: name the entries it runs now in scripts/job-holds.mjs, or take the job out of RUNS_PROJECT_IN where it runs no project's code`,
      );
  }
  return found;
}

// Each fault of the workflows `files` ({ "<file>": text }), given the events the starter kit's and the core's own callers
// start each called one on (`callers`: { "<file>": Set }) and the permissions that write they give it (`grants`:
// { "<file>": [..] }), as text; a called workflow no caller names is read as started on a pull request, with the host's
// default token.
export function faults(files, callers = {}, grants = {}) {
  const seen = new Set();
  const found = Object.entries(files).flatMap(([file, text]) =>
    workflowFaults(file, text, callers, grants, seen),
  );
  found.push(...stillRuns(files));
  for (const key of Object.keys(HOLDS_BESIDE_CHANGE))
    if (!seen.has(key))
      found.push(
        own`${key} is listed in HOLDS_BESIDE_CHANGE, but no such job checks out the change and holds anything. Mend: take it out of the list`,
      );
  return found;
}

// (a workflow's text read with the starter kit's placeholders filled, or null where it cannot be read)
const parsed = (text) => {
  try {
    return parseYaml(text.replace(/\{\{[a-z]+\}\}/gu, "x"));
  } catch {
    return null;
  }
};

// The events each called workflow of the core's is started on: the starter kit's calls, and the core's own (./).
export function callersOf(texts) {
  const callers = {};
  for (const text of texts) {
    const wf = parsed(text);
    if (!wf) continue;
    const ev = eventsOf(wf);
    for (const m of text.matchAll(CALL)) for (const e of ev) (callers[m[1]] ??= new Set()).add(e);
  }
  return callers;
}

// The permissions that write each called workflow of the core's is given by the jobs that call it, its own or its
// workflow's, the host's default where neither sets one.
export function grantsOf(texts) {
  const grants = {};
  for (const text of texts) {
    const wf = parsed(text);
    if (!wf) continue;
    for (const job of Object.values(wf.jobs ?? {})) {
      const m = CALLED.exec(String(job?.uses ?? ""));
      if (!m) continue;
      const list = (grants[m[1]] ??= []);
      for (const w of holds(job, wf).writes) if (!list.includes(w)) list.push(w);
    }
  }
  return grants;
}

export function report(root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")) {
  const read = (dir) =>
    Object.fromEntries(
      fs
        .readdirSync(path.join(root, dir))
        .filter((f) => /\.ya?ml(\.tmpl)?$/u.test(f))
        .map((f) => [f, readOwn(path.join(root, dir, f), { root })]),
    );
  let files, kit;
  try {
    files = read(".github/workflows");
    kit = read("setup/template/workflows");
  } catch (e) {
    return {
      status: 1,
      out: [],
      err: [
        own`FAIL the workflows could not be read (${e.message}). Mend: run it from a clone of the core, where .github/workflows/ and setup/template/workflows/ stand`,
      ],
    };
  }
  const texts = [...Object.values(kit), ...Object.values(files)];
  const found = faults(files, callersOf(texts), grantsOf(texts));
  if (found.length) return { status: 1, out: [], err: found.map((f) => `FAIL ${f}`) };
  return {
    status: 0,
    out: [
      `ok   no job of the core's ${Object.keys(files).length} workflows holds a secret or a write beside a pull request's code or a project's, but as listed or kept from it`,
    ],
    err: [],
  };
}

function main() {
  const { status, out, err } = report();
  for (const line of err) console.error(asText(line));
  for (const line of out) console.log(asText(line));
  return status;
}

if (guard(import.meta.url)) process.exitCode = main();
