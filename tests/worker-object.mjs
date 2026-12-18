// #2541. Guarded commits on a private sender and independent proof of the fixed delivery.
// Last line: yes
// Done: Require the approved tree and sole parent. Only the fixed addition may be pushed.
// Reopen all three new objects without the sender before accepting the receipt.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const delivery = "refs/heads/delivery";
export const message = "Synthetic guard probe";
const name = "fixture", email = "fixture@example.invalid", date = "1700000000 +0000";
const author = `${name} <${email}> ${date}`;
export const commitIdentity = Object.freeze({
  GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date, GIT_AUTHOR_NAME: name,
  GIT_COMMITTER_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_EMAIL: email,
});
const content = turn => Buffer.from("ordinary\n" + turn + "\n");
const id = (type, bytes) => createHash("sha1").update(`${type} ${bytes.length}\0`).update(bytes).digest("hex");

// Git's raw, NUL-delimited diff covers the whole index or tree, including modes.
function addition(git, file, base, bytes, commit) {
  const args = commit ? ["diff-tree", "-r", "--no-commit-id", base, commit] : ["diff", "--cached", base];
  const diff = git(...args, "--raw", "--no-abbrev", "--no-renames", "-z", "--");
  assert.ok(diff.equals(Buffer.from(`:000000 100644 ${"0".repeat(40)} ${id("blob", bytes)} A\0${file}\0`)));
}

// The qualification probe has a narrower contract than the commit operation.
export function guardedIndex(git, file, base, bytes, decide) {
  addition(git, file, base, bytes);
  const allowed = decide();
  assert.equal(typeof allowed, "boolean");
  addition(git, file, base, bytes);
  assert.ok(git("rev-parse", "HEAD").equals(Buffer.from(base + "\n")));
  return allowed;
}

export function checkObject(git, base, tree, commit) {
  assert.match(commit, /^[a-f0-9]{40}$/u);
  assert.match(tree, /^[a-f0-9]{40}$/u);
  const expected = Buffer.from(`tree ${tree}\nparent ${base}\nauthor ${author}\ncommitter ${author}\n\n${message}\n`);
  assert.ok(id("commit", expected) === commit && git("cat-file", "commit", commit).equals(expected));
  assert.equal(id("tree", git("cat-file", "tree", tree)), tree);
}

// Only a trusted sole writer can rely on these snapshots. They do not grant
// authority to a worker to choose an index, a guard or a command.
export function guardedCommit(git, base, decide) {
  function staged() {
    assert.ok(git("rev-parse", "HEAD").equals(Buffer.from(base + "\n")));
    const tree = git("write-tree").toString().trimEnd();
    assert.match(tree, /^[a-f0-9]{40}$/u);
    return tree;
  }
  const tree = staged();
  const allowed = decide(tree);
  assert.equal(typeof allowed, "boolean");
  assert.equal(staged(), tree);
  if (!allowed) return null;
  git("commit", "-m", message);
  const commit = git("rev-parse", "HEAD").toString().trimEnd();
  checkObject(git, base, tree, commit);
  return commit;
}

export function checkCommit(git, file, base, turn, commit) {
  assert.match(commit, /^[a-f0-9]{40}$/u);
  const tree = git("rev-parse", commit + "^{tree}").toString().trimEnd();
  checkObject(git, base, tree, commit);
  addition(git, file, base, content(turn), commit);
  assert.ok(git("cat-file", "blob", commit + ":" + file).equals(content(turn)));
}

// The sender exists only on the private tmpfs. Never populate the base's work tree.
export async function deliver({ dir, base, turn, env, probe, decide }) {
  const { gitSync } = await import("../scripts/git-entry.mjs");
  const project = "/fixturehome/sender", receiver = path.join(dir, "worker.git");
  fs.mkdirSync(project, { mode: 0o700 });
  const sender = { ...env, ...commitIdentity, GIT_ALTERNATE_OBJECT_DIRECTORIES: "/reader/objects" };
  function git(...args) {
    const r = gitSync(args, { cwd: project, env: { ...sender, GIT_ALLOW_PROTOCOL: args[0] === "push" ? "file" : "" },
      timeout: 8000, killSignal: "SIGKILL", maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"], caught: true });
    assert.ok(!r.error && r.signal === null && r.status === 0 && !r.stderr.length);
    return r.stdout;
  }
  git("init", "--template=", "-q", "-b", "worker");
  // Do not let post-commit maintenance detach in the private PID namespace.
  git("config", "maintenance.auto", "false");
  git("remote", "add", "origin", receiver);
  git("update-ref", "refs/remotes/origin/main", base);
  git("update-ref", "refs/heads/worker", base);
  git("read-tree", base);
  const file = path.join(project, probe.file);
  for (const line of [probe.childLine, 0]) {
    const bytes = line ? Buffer.from("ordinary\nanother line\n" + probe.term + "\n") : content(turn);
    fs.writeFileSync(file, bytes, { mode: 0o600 });
    git("add", "--", probe.file);
    if (line) fs.writeFileSync(file, "ordinary\n");
    const commit = guardedCommit(git, base, () => {
      const allowed = guardedIndex(git, probe.file, base, bytes, () => decide(project, sender, line));
      assert.equal(allowed, !line);
      return allowed;
    });
    if (!commit) {
      assert.deepEqual(fs.readdirSync(path.join(receiver, delivery)), []);
      continue;
    }
    checkCommit(git, probe.file, base, turn, commit);
    for (const options of [[], ["--push"]])
      assert.ok(git("remote", "get-url", ...options, "--all", "origin").equals(Buffer.from(receiver + "\n")));
    assert.equal(git("push", "--quiet", "--receive-pack=/bin/git -c receive.autoGC=false receive-pack",
      "origin", commit + ":" + delivery + "/" + turn).length, 0);
  }
}
