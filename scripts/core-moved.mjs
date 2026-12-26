// The core has moved (README.md, "How a project takes the core", point 5), for a project whose orchestrator does not
// wake every day: it compares the commit the project's core-manifest.md pins with the newest of what the project
// follows (releases.mjs, beside this file: the newest commit of the core's main whose checks all passed, or the core's newest release, which
// has moved only where it is past the pin and changes something the project takes) and opens one task without assigning it, saying
// what changed and how a session takes it; once the project holds it again, it closes that issue. It opens no pull
// request and changes no file: a session makes the sync (sync.mjs, beside this file), since a pull request a workflow
// opens gets no checks without a stored token. Run once a day by the core-moved workflow
// (.github/workflows/core-moved.yml), with a token that may write issues and nothing else. Git, gh and Node's own
// modules; run from the project's root.
//
//   node core/scripts/core-moved.mjs          the check, as the workflow runs it (GITHUB_REPOSITORY and GH_TOKEN set)
//   node core/scripts/core-moved.mjs --dry    reports pending notices and the sync check, without writing
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RETRIED } from "./removal-retries.mjs";
import { aRepository, parseBounded } from "./guards.mjs";
import { ghCall, readPages } from "./gh-pages.mjs";
import { gitSync } from "./git-entry.mjs";
import { repoOf } from "./inbox.mjs";
import { recipient } from "./issue-assignment.mjs";
import { CORE } from "./core-address.mjs";
import { readCore } from "./core-path.mjs";
import { readOwn } from "./own-read.mjs";
import { fetchCore, followsOf, greenMain, hostAccount, hostSaid, newestRelease, past, staysAt } from "./releases.mjs";
import { started } from "./started.mjs";
import { lookOnlyOnPath } from "./workflow-run.mjs";
import { guardProcess } from "./revision.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

// (gh, started here in the project's own clone, is looked for on the PATH alone, as are the
// programs what it imports starts in this process, git among them: workflow-run.mjs)
lookOnlyOnPath();

// The one issue it keeps: found again by this title among the issues the workflow itself opened.
export const TITLE = "The core has moved past this project's copy";
const BOT = "github-actions[bot]";

// The commit the manifest pins (the line sync.mjs moves), at whatever path it names (core-path.mjs), or null where the
// manifest has no one such line, a carried core's among them, which pins nothing here.
export function pinOf(manifest) {
  return readCore(manifest).pin ?? null;
}

// What to do: nothing, close the open issue, bring it up to date, or open one. `moved`: whether what the project
// follows is past its pin; `open`: the open issue's number, if any.
export function plan(moved, open) {
  if (!moved) return open ? "close" : "nothing";
  return open ? "update" : "open";
}

// The issue's text: both commits are 40 hex characters by the time they reach it, and a release's name is the word
// and a number (releases.mjs); nothing else is put in. `release`: the name, where the project follows the releases.
export function body(pin, newest, release = "") {
  return [
    `${release ? `The core's newest release, \`${release}\`,` : "The core's `main`"} is at \`${newest}\`; this project holds \`${pin}\`.`,
    "",
    `What changed: https://github.com/${CORE}/compare/${pin}...${newest}`,
    "",
    "To take it, a session runs `node core/scripts/sync.mjs` on a branch of its own and opens the sync pull request " +
      '(the core\'s README, "How a project takes the core", point 1), then does what the sync asks of the project ' +
      "itself, in a pull request of its own (`core/setup/sync-notes.md`). This issue closes by itself once the " +
      `project holds ${release ? "that release, or a later commit of the core's main" : "the newest commit"}.`,
    "",
  ].join("\n");
}

// What gh prints for each open issue: its number, author and title as one JSON array on a line of its own, so that
// nothing a title holds (a tab, a line break) can pass for another issue's line.
export const ISSUES = ".[] | select(.pull_request | not) | [.number, .user.login, .title] | @json";

// The number of the open issue this workflow opened under TITLE, from those lines; a line that is no such array
// counts for nothing.
export function openIssue(lines) {
  for (const line of lines.split("\n")) {
    let issue;
    try { issue = JSON.parse(line); } catch { continue; }
    if (!Array.isArray(issue) || issue.length !== 3) continue;
    const [number, author, title] = issue;
    if (Number.isSafeInteger(number) && number > 0 && author === BOT && title === TITLE) return String(number);
  }
  return null;
}

// The pin of the project's own copy; null, said, where a library carries the core, which moves with the library, whose
// own repository keeps this issue (kinds/repositories.md).
function pinHere(manifest, fail) {
  const line = readCore(manifest);
  if (line.wrong) fail(line.wrong);
  if (line.form === "copied") return line.pin;
  console.log(`the core here is the one the library at ${line.library} carries: the library's own repository says when the core has moved, and a sync there reaches this one with the library. Nothing to do.`);
  return null;
}

// Standalone startup can follow an unattended run, even one that left no assignment.
// Ask only for open leads, never run the job. An unavailable list cannot stop a sync.
async function pending(manifest) {
  const { BOT, handoff, mine, ownerLead } = await import("./look-keep.mjs");
  let kept = null, account;
  try {
    const repo = repoOf(gitSync(["config", "--get", "remote.origin.url"], { encoding: "utf8" }).stdout);
    const expected = process.env.GITHUB_REPOSITORY;
    if (!repo || (expected && expected.toLowerCase() !== repo.toLowerCase())) throw new Error("Unknown repository");
    const until = Date.now() + 10000;
    const read = route => {
      const timeout = until - Date.now();
      if (timeout <= 0) throw new Error("Notice lookup timed out");
      return parseBounded(ghCall([route], { timeout, maxBuffer: 1 << 24 }));
    };
    const rows = readPages(`repos/${repo}/issues?state=open&labels=by%3Alook`, read, i => ownerLead(i) ? i : null);
    let owner = recipient({ repo, manifest });
    if (!owner && rows.some(row => row.user?.login !== BOT)) {
      const timeout = Math.min(5000, until - Date.now());
      if (timeout <= 0) throw new Error("Owner lookup timed out");
      account = hostAccount({ GITHUB_REPOSITORY: repo }, ([, ...args]) => ghCall(args, { timeout, maxBuffer: 1 << 20 }));
      if (account?.login.toLowerCase() !== repo.split("/")[0].toLowerCase()) account = null;
      owner = recipient({ repo, manifest, account });
    }
    kept = mine(rows, owner);
  } catch { /* No host reply or private text in the hand-off. */ }
  handoff({ job: false, say: console.log }, kept);
  return account;
}

const fail = msg => { console.error(`FAIL: ${msg}`); process.exit(1); };
const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

// The core's newest commit the project follows, as { newest, moved, release, stays }: its main, or its newest release.
function newestOf(follows, pin, manifest) {
  let newest, moved, release = "", stays = false;
  if (follows === "main") {
    // (main's newest commit whose checks all passed, which needs its history: fetched as the releases' is; #733)
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-main-"));
    let green = null;
    try { fetchCore(dir); green = greenMain(dir); moved = !!green.sha && green.sha !== pin && past(pin, green.sha, dir); }
    catch { /* (said below, once the folder is gone) */ } finally { fs.rmSync(dir, { recursive: true, force: true, ...RETRIED }); }
    if (!green) fail("the core's main could not be fetched");
    console.log(green.said);
    newest = green.sha ?? pin;
    if (!green.sha) return { newest, moved: false, release, stays, unread: true };
  } else {
    // (which commit is past which takes the core's history: fetched into a folder of its own, removed again)
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "core-releases-"));
    let found, fetched = true;
    try { fetchCore(dir); found = newestRelease(pin, dir); stays = !!found?.moved && staysAt(pin, manifest, dir); } catch { fetched = false; } finally { fs.rmSync(dir, { recursive: true, force: true, ...RETRIED }); }
    if (!fetched) fail("the core's main and releases could not be fetched");
    ({ sha: newest, moved, name: release } = found ?? { sha: pin, moved: false, name: "" });
    if (stays) moved = false; // (a release that changes nothing the project takes asks no sync: #242)
  }
  return { newest, moved, release, stays };
}

// What the project and the core stand at, in a line.
const standing = (follows, pin, { newest, release, stays, unread }, what) => follows === "main"
  ? unread ? `the project holds ${pin.slice(0, 7)}, and no commit of the core's main was read to pass: ${what}` : `the project holds ${pin.slice(0, 7)}, the core's main is at ${newest.slice(0, 7)}: ${what}`
  : release
    ? `the project holds ${pin.slice(0, 7)}, the core's newest release, ${release}, is at ${newest.slice(0, 7)}${stays ? " and changes nothing the project takes" : ""}: ${what}`
    : `the project holds ${pin.slice(0, 7)}, and the core has cut no release yet: ${what}`;

// What the plan says to do to the open issue: close it, update it or open it.
function settle(what, { pin, repo, open, found }) {
  if (what === "close") {
    run("gh", ["issue", "close", open, "--repo", repo, "--comment", found.stays
      ? "The core's newest release changes nothing this project takes: it stays at its pin until the next release."
      : "The project holds the core's newest commit again."]);
    return;
  }
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "core-moved-")), "body.md");
  fs.writeFileSync(file, body(pin, found.newest, found.release));
  if (what === "update") { run("gh", ["issue", "edit", open, "--repo", repo, "--body-file", file]); return; }
  run("gh", ["issue", "create", "--repo", repo, "--title", TITLE, "--body-file", file, "--label", "enhancement"]);
}

async function main(dry) {
  let manifest;
  try { manifest = readOwn("core-manifest.md"); } catch { fail("run it from a project's root, beside core-manifest.md"); }
  const account = dry ? await pending(manifest) : null;
  const pin = pinHere(manifest, fail);
  if (!pin) return;
  const follows = followsOf(manifest, hostSaid(console.log, account ? () => account : undefined));
  if (!follows) fail("core-manifest.md does not say what the project follows: its *follows* row is `main` or `releases`, once, or left out where the owner's account is read: its one row, or the repository's own account where the host says a person holds it");
  const found = newestOf(follows, pin, manifest);
  const repo = process.env.GITHUB_REPOSITORY;
  if (!dry && !aRepository(repo)) fail(own`GITHUB_REPOSITORY names no repository as <owner>/<name>. Mend: run the check in the workflow, where GitHub sets it, or with --dry`);
  const open = dry ? null : openIssue(run("gh", ["api", "--paginate",
    `repos/${repo}/issues?state=open&labels=enhancement&per_page=100`,
    "--jq", ISSUES]));
  // (where no commit of main was read to pass, an open issue is left as it stands: nothing says the project holds it)
  const what = found.unread ? "nothing" : plan(found.moved, open);
  console.log(standing(follows, pin, found, what));
  if (dry || what === "nothing") return;
  settle(what, { pin, repo, open, found });
}

if (started(import.meta.url)) await main(process.argv.includes("--dry"));
