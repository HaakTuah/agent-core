// The settings only a project's owner can give (#1085; README.md, "Setting up (the owner's part)"), in one checklist:
// each setting of owner-settings.json, beside this file, with its state where GitHub lets it be read, a direct link to
// where it is set and what it protects. The owner takes it in one sitting, a session the owner starts in person, which
// applies each setting the owner approves, reads it back by running this again and says what is left. It is asked at a
// project's first taking of the core (init.mjs, and the first copy sync.mjs writes) and again only where a sync brings
// a setting the list at the old pin did not hold (`--since`, which sync.mjs gives). It reads, and writes nothing, on
// the host or in the project; it reports and fails nothing (core-changes/projects.md of the core, "Nothing locks a project"). Git, gh
// and Node's own modules.
//
//   node core/scripts/owner-settings.mjs                                   from a project's root: the checklist
//   node core/scripts/owner-settings.mjs --since <SHA> --fetched <dir>     the checklist where a setting is new since
//                                                                          that commit of the core, read from the
//                                                                          bare repository <dir>; else one line
//   ... --report                                                           for a sync's pull request: in a public
//                                                                          repository, the counts alone
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { repoOf } from "./inbox.mjs";
import { READ_MOST } from "./own-files.mjs";
import { coreText } from "./own-read.mjs";
import { reviewCalls } from "./review-caller.mjs";
import { inBare, plainEnv } from "./releases.mjs";
import { CORE, CORE_ID } from "./core-address.mjs";
import { CONTEXT } from "./review-status.mjs";
import { started } from "./started.mjs";
import { parseBounded } from "./guards.mjs";
import { guardProcess, OID } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export const SETTINGS = parseBounded(coreText("scripts/owner-settings.json"));
const LIST = "scripts/owner-settings.json";
// The most of an answer of GitHub's read (each of at most five reads, 30 s each; SECURITY.md, rule 5).
const ANSWER_MOST = 16 << 20;

// A name GitHub gives (a branch, a required check), as it is printed: a text alone, never markup or a line of its own
// in the pull request's description a sync writes it into, and at most 100 characters; anything else is no name.
export const shown = name => typeof name === "string" && name ? `\`${name.replace(/[\u0000-\u001f\u007f`]/g, "?").slice(0, 100)}\`` : null;

// gh's answer for a route of GitHub's API: { body } or { why }, never a throw. (No gh, no network, a route the account
// signed in here may not read: each is no answer, said as such.)
export function ghAsk(route) {
  const r = spawnSync("gh", ["api", route], { encoding: "utf8", maxBuffer: ANSWER_MOST, timeout: 30000, env: plainEnv() });
  // Neither JSON nor an HTTP code on stderr is conclusive if collection failed.
  const noAnswer = { why: "gh gave no answer here" };
  if (r.error || r.signal || !Number.isInteger(r.status)) return noAnswer;
  if (r.status === 0) {
    if (typeof r.stdout !== "string") return noAnswer;
    try { return { body: JSON.parse(r.stdout) }; } catch { return { why: "GitHub's answer was no JSON" }; }
  }
  const code = /\bHTTP (\d{3})\b/.exec(`${r.stderr}`)?.[1];
  return code ? { why: `GitHub answered ${code}${code === "403" || code === "404" ? ", which it gives an account that may not read it" : ""}` } : noAnswer;
}

// Each state: { given: true | false | null, said }; null where it could not be read or does not apply.
const given = said => ({ given: true, said: said ?? "given" });
const notGiven = said => ({ given: false, said: `not given${said ? `: ${said}` : ""}` });
const unread = why => ({ given: null, said: `not read: ${why ?? "GitHub gave no answer"}` });
const apart = why => ({ given: null, said: `does not apply here: ${why}` });

// A checklist can still have an open question after the specific gap is ruled out.
const noAction = state => ({ ...state, noAction: true });

// What the rules of the default branch hold (GitHub's rules for a branch, every ruleset's that applies to it).
function rulesOf(rules) {
  const types = new Set(rules.map(r => r?.type).filter(t => typeof t === "string"));
  const listed = r => Array.isArray(r?.parameters?.required_status_checks) ? r.parameters.required_status_checks : [];
  const checks = new Set(rules.filter(r => r?.type === "required_status_checks").flatMap(listed).map(c => c?.context).filter(c => typeof c === "string"));
  return { types, checks };
}

// Secret scanning or its push protection (`key`), from GitHub's answer for the repository (also look-host.mjs's
// scanningOf, in the core).
export function scanOf(host, key) {
  const repo = host.repo.body;
  if (!repo) return unread(host.repo.why);
  const status = repo.security_and_analysis?.[key]?.status;
  if (status === "enabled") return given();
  if (status === "disabled") return notGiven();
  return unread("GitHub's answer holds no such setting: the repository has none, or the account signed in here may not see its security settings");
}

// The core uses its own workflows. Read their required checks from the host,
// independently of a project's checklist and optional use of hosted delivery.
const here = repo => repo?.id === CORE_ID && repo.full_name === CORE;
const checksHere = ["check", "Analyze (actions)", "Analyze (javascript-typescript)", "size", "tests", "own-description"];

function coreRequirements(rules, lacks) {
  for (const name of checksHere) if (!rules.checks.has(name)) lacks.push(name);
  for (const type of ["code_quality", "code_scanning"]) if (!rules.types.has(type)) lacks.push(type);
  return lacks.length ? notGiven(`it lacks ${lacks.join(", ")}`)
    : given("core checks and rule types present. Verify their sources, tools and thresholds on GitHub");
}

// The ruleset on the default branch, from its rules (`rules`: rulesOf, or null where they were not read).
function rulesetOf(host, rules) {
  if (!rules) return unread(host.rules?.why ?? host.repo.why);
  const lacks = [["deletion", "deletions restricted"], ["non_fast_forward", "force pushes blocked"], ["pull_request", "a pull request required"]]
    .filter(([type]) => !rules.types.has(type)).map(([, said]) => said);
  if (here(host.repo.body)) return coreRequirements(rules, lacks);
  if (!rules.checks.has("core / core")) lacks.push("the status check `core / core` required");
  if (!lacks.length) {
    // (whether the checks required hold all of the project's own CI cannot be read exactly, so it is never ticked on a
    // guess: the core's part is said given, and the checks required beside it named for the owner to compare)
    const own = [...rules.checks].filter(c => c && c !== "core / core" && c !== CONTEXT).map(shown).filter(Boolean);
    return noAction(unread(`the core's part is given, and whether the project's own CI is required is not read: ${own.length ? `the checks required beside the core's are ${own.slice(0, 20).join(", ")}${own.length > 20 ? ` and ${own.length - 20} more` : ""}; compare them with the project's own jobs` : "no check is required beside the core's; where the project has CI of its own, require its checks"}`));
  }
  const none = rules.types.size ? "" : `no ruleset applies to ${shown(host.repo.body?.default_branch) ?? "the default branch"} (a branch protection of the older kind is not read here); `;
  return notGiven(`${none}it lacks ${lacks.join(", ")}`);
}

// Read the default branch's fetched commit, never a guessed ref or the working tree.
// No reader for an unavailable branch. A reader returns null for no regular file
// at that path, undefined for a failed or over-limit read, otherwise the text.
function onBranch(root, branch) {
  const ref = `refs/remotes/origin/${branch}`, env = { ...plainEnv(), GIT_LITERAL_PATHSPECS: "1" };
  // Collection can fail even when Git exits zero. Only a complete listing can establish absence.
  const git = (...args) => {
    const r = gitSync(["--no-replace-objects", ...args], { cwd: root, encoding: "utf8", maxBuffer: READ_MOST + 1024, env });
    return r.status === 0 && !r.error && !r.signal && r.stderr === "" && typeof r.stdout === "string" ? r.stdout : undefined;
  };
  if (typeof branch !== "string" || /[\u0000-\u001f\u007f]/.test(branch) || !fs.existsSync(path.join(root, ".git")) || git("check-ref-format", ref) !== "") return null;
  const sha = /^([0-9a-f]+)\r?\n$/u.exec(git("show-ref", "--verify", "-s", ref) ?? "")?.[1];
  if (!OID.test(sha ?? "") || git("cat-file", "-e", `${sha}^{commit}`) !== "") return null;
  return file => fileAt(git, sha, file);
}

function fileAt(git, sha, file) {
  const entry = git("ls-tree", "-z", "-l", "--full-tree", sha, "--", file);
  if (entry === "") return null;
  const match = /^((?:100644|100755|120000) blob|040000 tree|160000 commit) ([0-9a-f]+) +(\d+|-)\t([^\0]+)\0$/u.exec(entry ?? "");
  if (!match || match[4] !== file || !OID.test(match[2])) return undefined;
  const [, kind, id, size] = match;
  if (!kind.endsWith(" blob")) return size === "-" ? null : undefined;
  if (size === "-") return undefined;
  if (kind === "120000 blob") return null;
  if (Number(size) > READ_MOST) return undefined;
  const text = git("cat-file", "blob", id);
  return text !== undefined && Buffer.byteLength(text) === Number(size) ? text : undefined;
}

// For a verified posting caller, distinguish an unread host requirement from an absent one.
function postingStatus(host, required, pending) {
  if (required) return given();
  if (required === undefined) {
    const state = unread(host.rules?.why ?? host.repo.why);
    return pending === false ? noAction(state) : state;
  }
  if (pending === null) return unread("an advisory call can post, but another review call could not be verified");
  if (pending) return notGiven("advisory is off. Check whether the project wants GitHub to enforce this status");
  return noAction(notGiven("optional for advisory reporting. Keep the project's independent reviews"));
}

// Keep the host's answer separate from the project's choice to turn advisory off.
function reviewOf(host, rules, root) {
  const repo = host.repo.body;
  if (!repo) return unread(host.repo.why);
  if (here(repo)) {
    if (!rules) return unread(host.rules?.why);
    return rules.checks.has(CONTEXT) ? given("required by the host")
      : apart("the host does not require the status here. Verify direct reviews and both statuses before merging");
  }
  const required = rules?.checks.has(CONTEXT);
  const unknown = why => required ? noAction(unread(why)) : unread(why);
  const read = onBranch(root, repo.default_branch), branch = shown(repo.default_branch) ?? "the default branch";
  if (!read) return unknown(`${branch} is not fetched here, and the check runs that branch's copy of the core: fetch it (git fetch origin) and run this again`);
  const text = read(".github/workflows/security-review.yml");
  if (text === undefined) return unknown(`could not read \`.github/workflows/security-review.yml\` on ${branch} as last fetched`);
  if (text === null) return apart(`the project has no \`.github/workflows/security-review.yml\` on ${branch} as last fetched, so nothing posts the status, and a status required that never comes would hold every pull request`);
  const { posts, pending } = reviewCalls(text, repo.private === false, f => typeof read(f) === "string");
  if (posts === null) return unknown(`the project's \`.github/workflows/security-review.yml\` on ${branch} could not be read as YAML, calls no security review of the core's repository, gives it a \`root\` that does not hold the core there, starts on some pull requests alone, runs its call on a condition other than the kit's, is not in the kit's form (each job a call of the core's two workflows granted what it asks and given only the inputs it defines, needing only those jobs and none itself, no other key, \`concurrency\` among them), or gives \`private\` or \`advisory\` a value read only at its run, so whether its call posts the status on every pull request is not known`);
  if (!posts) return apart("in a private repository the check posts its status only where its call is given `with: private: true` or `advisory: false`, and a status required that never comes would hold every pull request");
  return postingStatus(host, required, pending);
}

// The secret PERSONAL_TERMS, by its name alone: from the list of the repository's secrets, and where the list runs past
// the page read, from GitHub's answer for the secret by name (`host.terms`), which 404 is "not there" once the list
// itself was readable.
function termsOf(host) {
  const list = host.secrets?.body, names = list?.secrets;
  if (!Array.isArray(names)) return unread(host.secrets?.why ?? host.repo.why);
  if (names.some(s => s?.name === "PERSONAL_TERMS")) return given("given (its value is not read)");
  if (!(Number.isInteger(list.total_count) && list.total_count > names.length)) return notGiven();
  if (host.terms?.body?.name === "PERSONAL_TERMS") return given("given (its value is not read)");
  if (/answered 404/.test(host.terms?.why ?? "")) return notGiven();
  return unread(host.terms?.why ?? "the list of secrets runs past the page read, and the secret was not asked by name");
}

// The state of each setting, by its id, read from what GitHub answered (`host`: { repo, rules, secrets, actions, terms? },
// each { body } or { why }) and the project's own files at `root`.
export function statesOf(host, root) {
  const rules = Array.isArray(host.rules?.body) ? rulesOf(host.rules.body) : null;
  const pinned = host.actions?.body?.sha_pinning_required;
  return {
    "secret-scanning": scanOf(host, "secret_scanning"),
    "push-protection": scanOf(host, "secret_scanning_push_protection"),
    ruleset: rulesetOf(host, rules),
    "security-review-required": reviewOf(host, rules, root),
    "sha-pinning": pinned === true ? given() : pinned === false ? notGiven() : unread(host.actions?.why ?? "GitHub's answer holds no such setting"),
    "personal-terms": termsOf(host),
    "reviewer-app": here(host.repo.body) ? apart("the core uses direct review") : unread("GitHub lists a repository's apps on that page to its admins alone, and to no sign-in a session holds"),
  };
}

// What GitHub answers for the repository, asked by `ask` (ghAsk, or a stand-in): four reads, and a fifth for the secret
// by name where the list of secrets runs past its page.
export function readHost(repo, ask = ghAsk) {
  const host = { repo: ask(`repos/${repo}`) };
  const branch = typeof host.repo.body?.default_branch === "string" ? host.repo.body.default_branch : null;
  host.rules = branch ? ask(`repos/${repo}/rules/branches/${encodeURIComponent(branch)}`) : { why: host.repo.why ?? "GitHub named no default branch" };
  host.secrets = ask(`repos/${repo}/actions/secrets?per_page=100`);
  const list = host.secrets.body;
  if (Array.isArray(list?.secrets) && Number.isInteger(list.total_count) && list.total_count > list.secrets.length && !list.secrets.some(s => s?.name === "PERSONAL_TERMS")) host.terms = ask(`repos/${repo}/actions/secrets/PERSONAL_TERMS`);
  host.actions = ask(`repos/${repo}/actions/permissions`);
  return host;
}

// The checklist, for `repo` ("owner/name", or null where the origin is on no github.com), the settings `fresh` names
// marked new; `script` is how a session runs this file from the project's root.
export function checklist({ repo, states, fresh = null, script }) {
  const counts = [true, false, null].map(v => SETTINGS.filter(s => states[s.id]?.given === v).length);
  const head = [
    `The settings only the owner gives${repo ? `, for ${repo}` : ""} (\`${script}\`; the core's README, "Setting up (the owner's part)"): ${counts[0]} given, ${counts[1]} not, ${counts[2]} not read or not for this repository. Nothing waits on them (the core's core-changes/projects.md, "Nothing locks a project").`,
    `Taken in one sitting: the owner starts a session in person, which applies each setting the owner approves, as the owner's own word allows what an agent tool's automatic mode refuses, never one without it, and none that may be billed, which the owner switches on alone (floor rule 14); it reads each back by running \`${script}\` again and says what is left.${repo ? "" : " The origin is on no github.com, so nothing was read and no link made: on another host its own protection of the default branch stands in for the ruleset (the core's tasks/hosts.md)."}`,
  ];
  const local = {
    ruleset: "Default branch rules, including the core's six checks, code scanning and code quality",
    "security-review-required": "Whether the host requires the review status",
    "reviewer-app": "Hosted reviews disabled by the owner",
  };
  const rows = SETTINGS.map(s => `- [${states[s.id]?.given === true ? "x" : " "}] ${repo === CORE && Object.hasOwn(local, s.id) ? local[s.id] : s.setting}${fresh?.includes(s.id) ? " (new since the copy before)" : ""}: ${states[s.id]?.said ?? "not read"}. Protects: ${s.protects}.${repo ? ` Set at: https://github.com/${repo}/${s.page}` : ""}`);
  return [...head, ...rows].join("\n");
}

// The checklist as a sync's pull request carries it (`--report`): whole only where GitHub answered the repository is
// private; else, public or not answered, its first line, the counts, and where the rest is read, since GitHub shows a
// repository's security settings to its admins alone.
export const forReport = (list, host, script) => host.repo?.body?.private === true ? list
  : `${list.split("\n")[0]}\nThe repository is public, or GitHub did not answer that it is private, so its settings' states stand in no pull request, since GitHub shows them to its admins alone: the owner's session runs \`${script}\` for the checklist and takes it in one sitting.`;

// The ids of the list at `sha` of the core, read from the bare repository `bare`; [] where that commit has none.
export function idsAt(sha, bare) {
  try { return JSON.parse(inBare(bare, ["show", `${sha}:${LIST}`])).map(s => s.id); } catch { return []; }
}

function main(argv) {
  const root = process.cwd(), script = path.relative(root, fileURLToPath(import.meta.url)).split(path.sep).join("/");
  const since = argv.indexOf("--since"), fetched = argv.indexOf("--fetched");
  let fresh = null;
  if (since >= 0) {
    if (!/^[0-9a-f]{40}$/.test(argv[since + 1] ?? "") || fetched < 0 || !argv[fetched + 1]) { console.error(ownMend`FAIL: give --since a full SHA of the core and --fetched the bare repository that holds it. Mend: run it as sync.mjs does, or with no argument for the checklist`); return 1; }
    const old = idsAt(argv[since + 1], path.resolve(argv[fetched + 1]));
    fresh = SETTINGS.map(s => s.id).filter(id => !old.includes(id));
    if (!fresh.length) { console.log(`No setting only the owner gives is new since ${argv[since + 1].slice(0, 7)}: the sitting is not asked again (\`${script}\` prints the checklist).`); return 0; }
  }
  const origin = gitSync(["config", "--get", "remote.origin.url"], { cwd: root, encoding: "utf8", env: plainEnv() });
  const repo = repoOf(origin.stdout);
  const host = repo ? readHost(repo) : { repo: { why: "the origin is on no github.com" }, rules: null, secrets: null, actions: null };
  const list = checklist({ repo, states: statesOf(host, root), fresh, script });
  console.log(argv.includes("--report") ? forReport(list, host, script) : list);
  return 0;
}

if (started(import.meta.url)) process.exitCode = main(process.argv.slice(2));
