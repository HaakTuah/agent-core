// Last line: yes
// Done: Stop trial reads outside the local scope and reject incomplete, mixed or whitespace-failing staged repairs.
// #2965. Read only a trusted base. Use the ordinary selector. The few narrower readings
// below are a trial for one operation, never a filter installed in a project's copy.
import { createHash } from "node:crypto";
import path from "node:path";
import { parseArgs } from "node:util";
import { counted } from "../scripts/file-size.mjs";
import { gitExec, gitSync } from "../scripts/git-entry.mjs";
import { parseBounded } from "../scripts/guards.mjs";
import { readOwn } from "../scripts/own-read.mjs";
import { library, opening, reading, real, regular, taken, outSet, whole } from "../scripts/reading.mjs";
import { markOf, unanswered } from "../scripts/split-mark.mjs";
import { started } from "../scripts/started.mjs";

// Half-open spans between actual source lines. Any edit restores the whole file until
// someone reviews the exclusions anew. No markers in the rules, no second text to update.
// Keep each safeguard pointer independent in case the other guide changes.
const testProof = ["When adding or reviewing", "How a test is written"];
const testSelection = ["- **A pull request", "- **A time mark"];
const testFailures = ["- **A test that fails", "- **A long measurement"];
// Both roles need the project settings to judge whether each step can ship on its own.
const projectSettings = ["The slots here", "## The queue"];
const cleaning = "tasks/cleaning.md";
const spans = {
  [cleaning]: ["7398d2c9787a2764", ["- **Size asks"]],
  "AGENTS.md": ["f99360925cad1cda", projectSettings,
    ["- **Whose words", "- **Who builds"], ["  - To plan, delegate", "  - Apply \"Owner decisions"],
    ["## How changes are made here"]],
  "tools/codex.md": ["92cc39faaa2bc855", ["For direct sessions", "| Tier"], ["Use the existing task", "Asked for a review"],
    ["- Its skills", "- The starter kit"], ["  These command hooks", "  On Windows"]],
  "tools/other-builders.md": ["7f3abd0850a6da69", ["- **The tests"]],
  "roles/shared/how-to-work.md": ["791f654b7ac9a72f", ["Finish the most", "- **A choice"],
    ["- **Read little", "- **A project's own rules"], ["- **The smallest setup", "- **Rule files"]],
  "roles/builder.md": ["4962935b896d3db1", ["**Read by task", "**Points of one issue"], ["**Hands over"]],
  "roles/shared/work-flow.md": ["c650c594df6f7a2f", ["**Sessions:", "- A builder no orchestrator"],
    ["## Git and GitHub", "- A PR's headings"]],
  "tasks/github-calls.md": ["b480002c987b9d2c", ["**One plain command", "## Cloud calls"]],
  "core-changes/projects.md": ["22fcc7d8cedaee34", ["Read in the core", "- **One process"],
    ["- **The core's checks", "- **The host is read"], ["- **A check that fails"]],
  "core-changes/parts.md": ["c62c2db9532c52fd", ["- **A part is asked again"]],
  "tasks/code-shape.md": ["ec38d01db9d309e4", ["- **Never worse", "- **Only the owner"],
    ["- **Between systems", "- **One program"], ["- **A boundary that crosses", "- **The build"],
    ["- **Adding a thing", "- **A port"], ["- **Near-copies", "**What has no mark"]],
  "tasks/tests.md": ["546f0e1151a4bb78", testProof, testSelection, testFailures],
  "tasks/reviews.md": ["3d0a658b2f0a0179", ["**Which:", "2. **No sign"], ["3. **Security", "   - In paired mode"],
    ["   - **A fix of a weakness", "   - **A fix is checked"],
    ["   - **What a posted review declares", "5. **When a PR passes"],
    ["7. **The fallback", "9. The core tests"], ["    - **Each PR has the headings"]],
};

// An assigned reader needs the local review criteria and authority, but has no PR,
// staffing or build to administer. Preserve the entire review guidelines and SECURITY.
const reviewer = {
  "AGENTS.md": [projectSettings,
    ["- **Whose words", "- **Who builds"], ["  - To plan, delegate", "  - Favour blockers"],
    ["- **This repository uses direct", "- **Reports from projects"], ["## Review guidelines"]],
  "tools/other-builders.md": [["- Report anything missing"]],
  "tasks/tests.md": [testProof, testSelection, ["- **A test that reaches the network", "- **A test that guards"], testFailures],
};

function excerpt(file, text, role) {
  const [digest, ...cuts] = spans[file] ?? [];
  if (!digest || !createHash("sha256").update(text).digest("hex").startsWith(digest)) return text;
  // Host administration stays with the assigner. A local builder still runs point 10.
  const ranges = role === "reviewer" ? reviewer[file] ?? cuts :
    file === "tasks/reviews.md" ? [["    - **The session's own run", "11. Moved"]] : cuts;
  const lines = text.split("\n");
  const at = marker => marker ? lines.findIndex(line => line.startsWith(marker)) : lines.length;
  const parts = [];
  for (const [first, next] of ranges) {
    const start = at(first), end = at(next);
    if (start < 0 || end <= start) return text;
    parts.push(lines.slice(start, end).join("\n"));
  }
  return parts.join("\n\n").trimEnd() + "\n";
}

class Refusal extends Error {}
class TestFirst extends Error {}
const fail = message => { throw new Refusal(message); };
const sha = value => /^[a-f0-9]{40}$/u.test(value);
// Never assign edits to this reader's own imports, even as part of an ordinary repair.
const inputs = new Set(["reading", "git-entry", "started", "revision", "tool-hooks", "own-mend", "own-read", "guards",
  "file-size", "split-mark"]
  .map(name => "scripts/" + name + ".mjs"));
const script = file => /^scripts\/[a-z0-9-]+\.mjs$/u.test(file);
const test = file => /^tests\/[a-z0-9-]+-test\.mjs$/u.test(file) && !file.includes("network");

function stagedContent(git, base, changes) {
  const fields = git("diff", "--cached", "--no-renames", "--raw", "--no-abbrev", "-z", base, "--").split("\0");
  const remaining = new Set(changes), edited = [];
  const mismatch = "Git status and the staged paths disagree. Recheck the checkout.";
  if (fields.pop() !== "" || fields.length !== 2 * changes.length) fail(mismatch);
  for (let i = 0; i < fields.length; i += 2) {
    const file = fields[i + 1];
    const entry = /^:100(?:644|755) 100(?:644|755) ([a-f0-9]{40}) ([a-f0-9]{40}) M$/u.exec(fields[i]);
    if (!entry || entry.includes("0".repeat(40)) || !remaining.delete("M  " + file)) fail(mismatch);
    if (entry[1] !== entry[2]) edited.push(file);
  }
  return edited;
}

export function checkIndex(git, planned, base, changes) {
  const files = stagedContent(git, base, changes);
  const onlyTests = changes.every(row => test(row.slice(3)));
  if (!files.some(test) || (!onlyTests && !files.some(script))) {
    if (files.length === changes.length) fail("Stage both the fix and its regression test.");
    fail("Stage content changes for both the fix and its regression test. File mode alone does not count.");
  }
  try { git("diff", "--cached", "--check", base, "--"); }
  catch (error) {
    // The next line of Git's diagnostic can contain sensitive source. Give locations only.
    const where = error.stdout?.split("\n").map(line => /^(.*?):(\d+): /u.exec(line))
      .filter(match => match && (script(match[1]) || test(match[1])) && planned.includes(match[1]))
      .map(match => match[1] + ":" + match[2]);
    if (!where?.length) throw error;
    fail("Fix git diff --cached --check whitespace or conflict markers at " + where.join(", ") + ". Stage again.");
  }
  return files;
}

function localEdits(git, status, planned, base, check, recovering) {
  const branch = git("branch", "--show-current").trim();
  if (!branch || branch === "main") fail("Switch to the assigned task branch at the verified base.");
  const changes = status().split("\0").filter(Boolean);
  if (changes.length && !check && !recovering) fail("Start in a clean checkout at the assigned base.");
  if (changes.some(row => !/^( M|M |MM) /u.test(row) || !planned.includes(row.slice(3))))
    fail("Unassigned or unsupported edits. Recheck scope and changed paths with the assigner.");
  if (check) {
    if (changes.some(row => !row.startsWith("M  "))) fail("Stage all intended edits. Leave no unstaged changes.");
    return { paths: planned, staged: checkIndex(git, planned, base, changes) };
  }
  return { paths: planned };
}

function pathsFor(dir, role, base, head, planned, options) {
  const flags = ["--no-optional-locks", "--no-replace-objects"];
  const limits = { cwd: dir, timeout: 10000, maxBuffer: 1 << 20, encoding: "utf8" };
  const git = (...args) => gitExec([...flags, ...args], { ...limits, stdio: ["ignore", "pipe", "ignore"] });
  const status = () => {
    const result = gitSync([...flags, "status", "--porcelain=v1", "-z", "--untracked-files=all"],
      { ...limits, stdio: ["ignore", "pipe", "pipe"] });
    const listing = whole(result);
    if (result.signal || typeof listing !== "string") throw new Error("Git status failed");
    // Git can omit paths and still succeed. Its diagnostics may contain private names.
    if (result.stderr?.length !== 0) fail("Git status may be incomplete. Resolve its diagnostics in the checkout.");
    return listing;
  };
  if (!sha(base) || !sha(head)) fail("Supply full verified base and head SHAs.");
  const expected = [base, base, head];
  const actual = git("rev-parse", "HEAD", "refs/remotes/origin/main", head + "^{commit}").trim().split("\n");
  if (actual.join() !== expected.join()) fail("Use a trusted checkout at the assigned origin/main with the exact head available.");
  if (role === "builder" && base === head) return localEdits(git, status, planned, base, options.check, options.read);
  if (role !== "reviewer" || options.check || planned.length || git("merge-base", base, head).trim() !== base)
    fail("Start the builder at base or review a head on that base without hand-picked paths.");
  if (status()) fail("Review from a clean main checkout.");
  const diff = (...flags) => git("diff", "--no-renames", "--name-only", "-z", ...flags, base, head, "--");
  if (diff("--diff-filter=m")) fail("Only edits to existing files fit this trial.");
  return { paths: diff().split("\0").filter(Boolean) };
}

function selection(lib, role, paths) {
  const kinds = ["bug", "test", "input", "check"];
  if (role === "reviewer") kinds.push("review", "security-review");
  const select = kinds => reading(lib, { role, tools: ["codex"], kinds, paths });
  const got = select([...kinds, "system", "licence"]);
  if (got.error) fail("Restore the role file.");
  // A role or path can independently require either topic. Never defer that reading.
  const conditional = new Set(["tasks/code-shape.md"]);
  if (role === "builder") conditional.add("floor/topics/licences.md");
  for (const { file } of select(kinds).task) conditional.delete(file);
  return { got, conditional };
}

// Measure only on the clean builder base. Never substitute zero for a failed read.
function sizeFacts(dir, paths) {
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const config = ".github/sizes.json";
  const bytes = file => readOwn(path.join(dir, file), { root: dir, bytes: true, linked: false });
  try {
    if (real(dir, config) !== "file") throw new Error();
    const { split, past = {} } = parseBounded(new TextDecoder("utf-8", { fatal: true }).decode(bytes(config)));
    if (!positive(split) || !past || typeof past !== "object" || Array.isArray(past)) throw new Error();
    const sizes = new Map(), prior = [];
    const facts = paths.map((file, i) => {
      if (!sizes.has(file)) sizes.set(file, counted(bytes(file)));
      const n = sizes.get(file), line = past[file];
      if (line !== undefined && (n <= split || !positive(markOf(line)) ||
          (line.why !== undefined && typeof line.why !== "string"))) throw new Error();
      if (n <= split) return split - n;
      if (unanswered(n, line)) return "due";
      prior.push(`#${i + 1} ${n}/${markOf(line)}` + (Number.isInteger(line) ? " (mark alone)" : ""));
      return "answered";
    });
    return { facts, prior };
  } catch {
    fail("Cannot verify sizes. Check the planned files and .github/sizes.json for valid marks and readable files up to 1 MiB.");
  }
}

// Keep planned paths private. Only the builder can anticipate growth or new readers.
function sizeAdvice(dir, paths, guideName) {
  const { facts, prior } = sizeFacts(dir, paths);
  const when = [];
  if (facts.includes("due")) when.push("where due");
  if (facts.some(Number.isInteger)) when.push("if growth may exceed the bytes left");
  if (prior.length) when.push("for answered files facing growth or a new reader type");
  const marks = prior.length ? ` Current bytes/mark: ${prior.join(", ")}.` : "";
  return `Bytes left to split mark (path order): ${facts.join(", ")}.${marks} ` +
    `Before editing, --read ${guideName} ${when.join(" or ")}. Apply its rule on who could read less. ` +
    "For audits, splits, other cleaning or doubt, stop for whole files.";
}

function documents(dir, role, paths) {
  if (paths.length > 32 || paths.some(f => f.length > 128)) fail("The trial takes up to 32 paths of 128 characters each.");
  if (paths.some(f => inputs.has(f))) fail("Use the ordinary route for a change to the trial's own dependencies.");
  if (!paths.some(script) || !paths.some(test) || paths.some(f => !(script(f) || test(f)) || real(dir, f) !== "file"))
    fail("Use existing local scripts/*.mjs and tests/*-test.mjs only. Check for live effects before running.");
  const all = library(dir, "");
  if (all.links.length) fail("Restore regular rule files in a trusted checkout.");
  const review = role === "reviewer";
  const { got, conditional } = selection(taken(all, outSet()), role, paths);
  const start = new Set(["AGENTS.md", "core-changes/offline-fix.md", ...got.start, "tools/codex.md"]);
  if (review) start.add("SECURITY.md");
  const files = new Set([...start, ...got.task.map(t => t.file), "tasks/reviews.md", "floor/topics/weaknesses.md"]);
  if (!review) files.add("tasks/github-calls.md");
  // An independent reason to read the guide always takes precedence over the size excerpt.
  const sizeOnly = !review && !files.has(cleaning);
  if (sizeOnly) files.add(cleaning);
  // A missing module can silently disappear from discovery. Keep the trial's minimum set.
  const required = ["tools/other-builders.md", "roles/shared/how-to-work.md", "tasks/bugs.md", "tasks/test-writing.md",
    "tasks/test-strength.md", "tasks/tests.md", "tasks/code-shape.md", "core-changes/parts.md", "core-changes/projects.md"];
  const topics = ["input", "licences", "workflows"];
  if (review) {
    required.push("roles/shared/review-guidelines.md", "floor/threat-model.md");
    topics.push("accounts", "dependencies", "protected-files", "reviews", "weaknesses", "what-ships");
  } else required.push("roles/shared/inbox.md", "roles/shared/work-flow.md");
  if ([...required, ...topics.map(t => "floor/topics/" + t + ".md")].some(f => !files.has(f)))
    fail("Restore missing guidance or review changes to the ordinary selector.");
  return [...files].map(file => {
    const text = regular(dir, file);
    if (!text?.trim()) fail("Restore missing guidance in a trusted checkout.");
    const body = file === cleaning && !sizeOnly ? text : excerpt(file, text, role);
    return { file, start: start.has(file), text: body, trigger: conditional.has(file) && opening(text),
      advice: file === cleaning && body !== text };
  });
}

export function guide(dir, args) {
  const { positionals, values } = parseArgs({ args, allowPositionals: true,
    options: { read: { type: "string", multiple: true }, check: { type: "boolean" }, bytes: { type: "boolean" } } });
  const [role, operation, base, head, ...planned] = positionals;
  if (!["builder", "reviewer"].includes(role) || operation !== "offline")
    fail("Only assigned offline builders and reviewers. Before possible network use read tasks/tests.md and tasks/test-runs.md.");
  if (values.check && values.read) fail("Run --check separately after reading.");
  if (values.bytes && (values.read || values.check)) fail("Use --bytes only on the plan. Omit it for --read and --check.");
  const { paths, staged } = pathsFor(dir, role, base, head, planned, values);
  const docs = documents(dir, role, paths);
  if (values.check) {
    if (!staged.some(script)) throw new TestFirst("Only tests staged. Do not commit. " +
      "Run the test and confirm it fails for the reported reason. Then stage the fix and rerun --check.");
    return "";
  }
  if (values.read) return [...new Set(values.read)].map(file =>
    docs.find(d => d.file === file)?.text ?? fail("Choose a listed file for --read.")).join("\n");
  return plan(dir, paths, docs, values.bytes);
}

function plan(dir, paths, docs, bytes) {
  const label = d => bytes ? `${d.file} (${Buffer.byteLength(d.text)})` : d.file;
  const files = list => list.map(label).join(" ");
  const conditional = docs.filter(d => !d.start && d.trigger);
  const task = files(docs.filter(d => !d.start && !d.trigger && !d.advice));
  const also = conditional.length ? " | Read now unless explicitly excluded: " + files(conditional) : "";
  const advice = docs.filter(d => d.advice).map(d => sizeAdvice(dir, paths, label(d)));
  const units = bytes ? "UTF-8 bytes per file plus one between files, tokens unknown. Remove --bytes for --read or --check.\n" : "";
  return [units + "Verify issue and offline scope. For listed files missing from context, append --read FILE to the original command " +
    "with all arguments. Repeat the flag in one run only if all output fits. " +
    "Open other required rules directly on the trusted base, even on resume.",
    "Start: " + files(docs.filter(d => d.start)),
    "Task: " + task + also, ...conditional.map(d => d.trigger), ...advice, ""].join("\n");
}

if (started(import.meta.url)) {
  try { process.stdout.write(guide(process.cwd(), process.argv.slice(2))); }
  catch (e) {
    if (e instanceof TestFirst) console.error(e.message);
    else {
      const reason = e instanceof Refusal ? e.message : "Check arguments, Git access, output limits and the assigned revisions.";
      console.error("Stop the trial.", reason, "Return to AGENTS.md and scripts/reading.mjs with full files before acting.");
    }
    process.exitCode = 1;
  }
}
