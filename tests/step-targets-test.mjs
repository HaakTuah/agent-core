// A failed step must leave the project's work intact, including across recovery (#2965).
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { root as core, scratchRepositories, tally } from "../scripts/scratch-core.mjs";
import { MANIFEST, held, Unwritten } from "../scripts/step-writers.mjs";
import { project, setAside } from "../scripts/steps.mjs";
import { writtenSoFar } from "../scripts/step-targets.mjs";
import moved from "../scripts/steps/450-the-rules-in-folders-that-say-who-reads-them-or.mjs";
import kinds from "../scripts/steps/870-the-rules-for-a-kind-of-project-in-a-folder-of-their-own.mjs";

const { fresh, git, run, env } = scratchRepositories("step-targets-"), root = fresh("project");
const { ok, done } = tally();
const at = f => path.join(root, f), put = (f, t) => fs.writeFileSync(at(f), t), read = f => fs.readFileSync(at(f), "utf8");
const rule = "AGENTS.md", old = "# Project\n@core/modules/how-to-work.md\n";
const manifest = pin => `Core: ${CORE} at ${pin.repeat(40)}, copied whole under core/\nPaths: roles/, tasks/, tools/, scripts/\n`;
const crlf = t => t.replaceAll("\n", "\r\n");
function mixed(text) {
  const [first, ...rest] = text.split("\n");
  return `${first}\r\n${rest.join("\n")}`;
}
const fail = () => { throw new Error("no stash"); };
function refused(action) {
  try { action(); } catch (e) { return e instanceof Unwritten && !e.message.includes(root); }
  return false;
}
git(root, "config", "user.name", env.GIT_AUTHOR_NAME);
git(root, "config", "user.email", env.GIT_AUTHOR_EMAIL);
put(rule, old);
put(MANIFEST, manifest("a"));
put(".gitignore", "ignored\n");
git(root, "add", "-A");
git(root, "commit", "-qm", "start");
const reset = () => git(root, "checkout", "-q", "HEAD", "--", rule, MANIFEST);
const move = busy => moved.write(project(root), busy);
const clean = held(root);
put(rule, crlf(old));
ok(refused(() => move(clean)) && read(rule) === crlf(old), "a uniform conversion also needs Git evidence on an ordinary file");
reset();
put(rule, mixed(old));
ok(refused(() => move(clean)) && read(rule) === mixed(old), "an edit to one line ending survives a moved-path step");
reset();
put(MANIFEST, mixed(manifest("b")));
ok(held(root).has(MANIFEST), "a pin does not excuse a mixed line-ending change");
put(MANIFEST, "Core: changed\n" + manifest("b").split("\n").slice(1).join("\n"));
ok(held(root).has(MANIFEST), "a malformed line earns no pin exception");
put(MANIFEST, manifest("b").replace("under core/", "under other/"));
ok(held(root).has(MANIFEST), "the copy's path is not part of the pin");
reset();
if (git(root, "config", "--bool", "core.filemode") === "true") {
  const mode = () => fs.statSync(at(rule)).mode & 0o777, normal = mode();
  const permit = held(root);
  fs.chmodSync(at(rule), 0o444);
  ok(refused(() => move(permit)) && read(rule) === old && mode() === 0o444, "a replacement respects a read-only destination");
  fs.chmodSync(at(rule), 0o755);
  ok(refused(() => move(permit)) && read(rule) === old && mode() === 0o755, "a local executable change survives the writer");
  put(MANIFEST, manifest("b"));
  fs.chmodSync(at(MANIFEST), 0o755);
  ok(held(root).has(MANIFEST), "a changed working mode is no pin");
  git(root, "add", "--", MANIFEST);
  ok(held(root).has(MANIFEST), "a changed staged mode is no pin");
  reset();
  const busy = held(root);
  move(busy);
  const written = read(rule);
  fs.chmodSync(at(rule), 0o755);
  ok(refused(() => setAside(root, [rule], fail, busy)) && read(rule) === written && mode() === 0o755, "recovery protects later permission changes");
  reset();
  git(root, "config", "core.filemode", "false");
  const ignored = held(root);
  fs.chmodSync(at(rule), 0o750);
  ok(move(ignored).includes(rule) && mode() === 0o750, "a repository ignoring executable changes keeps the file's permissions");
  ok(!setAside(root, [rule], undefined, ignored) && mode() === 0o750 && read(rule) === old && !git(root, "stash", "list"),
    "where Git would lose the executable permissions, the step is put back directly");
  git(root, "config", "core.filemode", "true");
  fs.chmodSync(at(rule), normal);
  reset();
}
for (const conversion of ["attribute", "autocrlf"]) {
  if (conversion === "attribute") put(".gitattributes", rule + " text eol=crlf\n");
  else git(root, "config", "core.autocrlf", "true");
  fs.unlinkSync(at(rule));
  reset();
  const busy = held(root);
  ok(move(busy).includes(rule) && read(rule) === crlf(old.replace("modules/", "roles/shared/")), "round trip for step-targets.mjs: moved paths keep Git's " + conversion + " checkout");
  ok(!setAside(root, [rule], fail, busy) && read(rule) === crlf(old), "failed stash restores that checkout");
  if (conversion === "attribute") fs.unlinkSync(at(".gitattributes"));
  else git(root, "config", "--unset", "core.autocrlf");
  put(rule, old);
}
const p = project(root), write = fs.writeFileSync, names = () => fs.readdirSync(root).sort().join();
const before = names();
try {
  fs.writeFileSync = (dest, data, options) => { write(dest, Buffer.from(data).subarray(0, 2), options); throw new Error(root); };
  ok(refused(() => kinds.write(p, held(root))) && read(MANIFEST) === manifest("a") && !writtenSoFar(p).length && names() === before,
    "a failed manifest write reports no change, keeps the old file and removes temporary output");
} finally { fs.writeFileSync = write; }
reset();
const prepare = () => {
  put(MANIFEST, manifest("b"));
  git(root, "add", "--", MANIFEST);
  put(MANIFEST, manifest("c"));
  const busy = held(root);
  kinds.write(project(root), busy);
  return busy;
};
if (git(root, "config", "--bool", "core.filemode") === "true") {
  const mode = () => fs.statSync(at(MANIFEST)).mode & 0o777, normal = mode();
  for (const pinned of [false, true]) {
    fs.chmodSync(at(MANIFEST), 0o600);
    const busy = pinned ? prepare() : held(root);
    if (!pinned) kinds.write(project(root), busy);
    move(busy);
    const index = git(root, "ls-files", "--stage");
    const pushed = setAside(root, [rule, MANIFEST], undefined, busy);
    ok((normal === 0o600 || (!pushed && !git(root, "stash", "list"))) && mode() === 0o600 && read(rule) === old
      && read(MANIFEST) === manifest(pinned ? "c" : "a") && git(root, "ls-files", "--stage") === index,
      "the whole batch preserves a private manifest and its index " + (pinned ? "with distinct pins" : "without pins"));
    reset();
    fs.chmodSync(at(MANIFEST), normal);
  }
}
const pins = prepare();
move(pins);
const stop = () => { put(rule, "later"); fail(); };
ok(refused(() => setAside(root, [MANIFEST, rule], stop, pins)) && read(MANIFEST) === manifest("c")
  && git(root, "show", ":" + MANIFEST) === manifest("b").trim() && read(rule) === "later", "a later recovery refusal leaves both earlier pins and the later save intact");
reset();
const successful = prepare();
ok(setAside(root, [MANIFEST], undefined, successful) && read(MANIFEST) === manifest("c") && git(root, "show", ":" + MANIFEST) === manifest("b").trim()
  && git(root, "show", "stash:" + MANIFEST).includes("kinds/"), "a real stash holds the step and leaves staged and working pins distinct");
reset();
const late = prepare();
const save = () => { reset(); put(MANIFEST, mixed(manifest("a"))); };
ok(refused(() => setAside(root, [MANIFEST], save, late)) && read(MANIFEST) === mixed(manifest("a")), "pin recovery refuses a later save after checkout");
reset();
const mutation = () => run(root, path.join(core, "scripts/mutation-tools.mjs"), "--write");
const local = manifest("a") + "\nLocal note\n";
put(MANIFEST, local);
fs.linkSync(at(MANIFEST), at("ignored"));
const blocked = mutation();
ok(blocked.status === 1 && /Mend:/u.test(blocked.out) && !blocked.out.includes(root) && read("ignored") === local && read(MANIFEST) === local,
  "an explicit row update refuses a shared file and gives guidance");
fs.unlinkSync(at("ignored"));
put(MANIFEST, local);
const updated = mutation();
ok(updated.status === 0 && /row written/u.test(updated.out) && read(MANIFEST).startsWith(local) && read(MANIFEST).includes("*mutation tool*"),
  "an explicit row update preserves the rest of the local manifest");
done("step destinations");
