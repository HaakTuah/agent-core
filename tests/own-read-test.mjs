// Tests of the one reader of the core's scripts (scripts/own-read.mjs; #1579), its hostile tests (SECURITY.md, rule 5):
// a file of the folder named read whole, and each hostile case refused with nothing of it used: too long (a byte past
// its bound), the wrong type (a folder, a device, a pipe), a file path out of the folder (a link, a `..` after one),
// nothing at all (none there, a link that leads nowhere, no path), each in time; readOwn's errors as fs.readFileSync's,
// its codes kept; coreText within the core's own folder; and the standard input within its bound. How the manifest's
// reader reads through it: core-path-read-test.mjs. Node's own modules only.
//
//   node tests/own-read-test.mjs
import fs from "node:fs";
import path from "node:path";
import { CORE_ROOT, MIB, coreText, inputText, openedInside, ownText, readOwn } from "../scripts/own-read.mjs";
import { pipe, quick } from "../scripts/hostile.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const code = fn => { try { fn(); return null; } catch (e) { return e.code ?? "none"; } };
const LINKS = process.platform !== "win32"; // (a link, a device and a pipe need what Windows may not give)

{
  const top = scratchDir("own-read-test-"), away = scratchDir("own-read-away-");
  fs.writeFileSync(path.join(top, "a.md"), "inside\n"); fs.writeFileSync(path.join(top, "empty.md"), "");
  fs.writeFileSync(path.join(away, "b.md"), "outside\n"); fs.mkdirSync(path.join(top, "dir"));
  const at = f => path.join(top, f), own = (f, o = {}) => ownText(at(f), { root: top, ...o });

  ok(own("a.md") === "inside\n" && own("empty.md") === "" && readOwn(at("a.md"), { root: top }) === "inside\n",
    "a regular file inside the folder is read whole, and an empty one as the empty text");
  const bytes = own("a.md", { bytes: true });
  ok(Buffer.isBuffer(bytes) && bytes.toString("utf8") === "inside\n", "given bytes, its bytes are read, as a Buffer");
  ok(own("a.md", { bound: 7 }) === "inside\n" && own("a.md", { bound: 6 }) === null && code(() => readOwn(at("a.md"), { root: top, bound: 6 })) === "ENOTOWN",
    "too long: a file of its bound exactly is read, and one a byte past it is not, readOwn throwing");
  // (#2684: the open file measures seven bytes. Hand the reader the bytes it then gives, a short read at a time
  // where asked, so a change after the measurement needs no race.)
  const readAs = (text, bound = MIB, piece = Infinity) => {
    const { readSync } = fs, data = Buffer.from(text), sizes = [];
    let sent = 0;
    fs.readSync = (_fd, chunk, offset, length) => {
      sizes.push(chunk.length);
      const n = data.copy(chunk, offset, sent, sent + Math.min(length, piece));
      sent += n;
      return n;
    };
    try { return { text: own("a.md", { bound }), sizes }; } finally { fs.readSync = readSync; }
  };
  const tiny = readAs("inside\n");
  ok(tiny.text === "inside\n" && tiny.sizes.length === 2 && tiny.sizes[0] <= 8 && tiny.sizes[1] === 1,
    "a small file asks for at most its size and one more byte, and one byte to tell it ended", JSON.stringify(tiny.sizes));
  ok(readAs("123456789", 9).text === "123456789" && readAs("1234567890", 9).text === null,
    "a file that grew is read to the bound, and refused one byte beyond it");
  ok(readAs("short", 7, 2).text === "short" && readAs("", 7).text === "" && readAs("inside\n", 7, 2).text === "inside\n",
    "short reads continue to the end, even where the file shrank or became empty");
  ok(own("a.md", { head: 3 }) === "ins" && own("a.md", { head: 3, bound: 1 }) === "ins" && own("a.md", { head: 99 }) === "inside\n" && own("a.md", { head: 3, tail: 3 }) === "ins" && own("dir", { head: 3 }) === null,
    "given head, a file's first bytes alone are read, whatever its size, given tail too, and still only of a regular file");
  ok(own("a.md", { tail: 3 }) === "de\n" && own("a.md", { tail: 99 }) === "inside\n" && own("a.md", { tail: 2, bound: 1 }) === "e\n" && own("dir", { tail: 3 }) === null,
    "given tail, a file's last bytes alone are read, whatever its size, and still only of a regular file");
  fs.linkSync(at("a.md"), at("twin.md"));
  ok(own("a.md", { single: true }) === null && own("twin.md", { single: true }) === null && own("empty.md", { single: true }) === "" && own("twin.md") === "inside\n",
    "given single, a file with a second name is not read, checked on the file opened, and one of its own is");
  ok(own("dir") === null && code(() => readOwn(at("dir"), { root: top })) === "ENOTOWN", "the wrong type: a folder is not read");
  ok(own("none.md") === null && code(() => readOwn(at("none.md"), { root: top })) === "ENOENT" && code(() => readOwn(null)) === "ENOTOWN" && ownText(42) === null,
    "nothing at all: a file not there throws ENOENT, as fs.readFileSync does, and what is no path is not read");
  // (a path node refuses to look at, on every system, and a name past the system's bound, where the system says so: on
  // Windows it says such a name stands nowhere)
  const unlooked = [[at("a\u0000b.md"), "ERR_INVALID_ARG_VALUE"], ...process.platform === "win32" ? [] : [[at(`${"n".repeat(300)}.md`), "ENAMETOOLONG"]]];
  ok(unlooked.every(([f, why]) => code(() => readOwn(f, { root: top })) === "ENOTOWN" && String((() => { try { readOwn(f, { root: top }); } catch (e) { return e.message; } })()).includes(`cannot be looked at (${why})`)),
    "a path that cannot be looked at, otherwise than by standing nowhere, is not read and says why, never taken for missing");
  ok(code(() => readOwn(path.join(at("a.md"), "b.md"), { root: top })) === "ENOENT",
    "a path through a file, as if it were a folder, stands nowhere: missing, as one not there is");
  ok(ownText(path.join(away, "b.md"), { root: top }) === null && ownText(`${top}/../${path.basename(away)}/b.md`, { root: top }) === null,
    "a file path out of the folder, named outright or by `..`, is not read");
  ok(/is no regular file inside the folder .* Mend: /u.test((() => { try { readOwn(at("dir"), { root: top }); } catch (e) { return e.message; } })()),
    "readOwn's error names the file, why it was not read and its mend");
  {
    const said = (f, o) => { try { readOwn(f, o); } catch (e) { return e.message; } return ""; };
    // (a path as the error's message shows it, quoted as JSON: so with each backslash doubled, as on Windows)
    const shown = p => JSON.stringify(p).slice(1, -1);
    const inRoot = said(at("dir"), { root: top }), outRoot = said(path.join(top, "..", "x.md"), { root: top });
    ok(inRoot.startsWith('"dir" ') && !inRoot.includes(shown(top)), "readOwn, given a root, names the file from it, never by its whole path");
    ok(outRoot.startsWith('"x.md" ') && !outRoot.includes(shown(path.dirname(top))), "and one out of the root by its own name alone");
    ok(said(at("dir")).startsWith(JSON.stringify(at("dir"))) && said(at("dir"), { root: null }).includes(shown(top)), "given no root, or one that is no path, it names the file as given, and throws no other error");
  }

  if (LINKS) {
    for (const [to, f] of [["a.md", "in.md"], [path.join(away, "b.md"), "out.md"], ["dir", "folder.md"], ["/dev/null", "zero.md"], ["gone.md", "gone.md"]]) fs.symlinkSync(to, at(f));
    fs.mkdirSync(path.join(away, "sub")); fs.symlinkSync(path.join(away, "sub"), at("lnk"));
    ok(own("in.md") === "inside\n" && own("in.md", { linked: false }) === null, "a link inside the folder reads as the file it leads to, and as none where links are refused");
    ok(["out.md", "folder.md", "zero.md"].every(f => own(f) === null) && ownText(`${top}/lnk/../a.md`, { root: top }) === null,
      "a link out of the folder, to a folder or to a device is not read, nor a path with a `..` after a link out of it");
    ok(own("gone.md") === null && code(() => readOwn(at("gone.md"), { root: top })) === "ENOTOWN", "a link that leads nowhere is not read");
    ok(quick(() => own("zero.md") === null) && quick(() => ownText("/dev/null", { root: "/dev" }) === null),
      "a device is not read");
    const fifo = at("fifo");
    if (pipe(fifo)) ok(quick(() => own("fifo") === null), "the wrong type: a pipe is not read, and nothing waits on it");
  }
}

{
  ok(coreText("scripts/own-read.mjs").includes("export function readOwn") && path.resolve(CORE_ROOT, "scripts") === path.resolve(import.meta.dirname, "..", "scripts"),
    "a file of the core's own is read from the core's own folder");
  // (named from the core's folder, as coreText takes it: where the temporary folder lies on another drive, as on
  // Windows' runners, no such name reaches it, and the file is made beside the core's folder instead, then taken away)
  let outside = path.join(scratchDir("own-read-outside-"), "outside.md"), beside = null;
  if (path.isAbsolute(path.relative(CORE_ROOT, outside))) outside = path.join(beside = fs.mkdtempSync(path.join(path.dirname(CORE_ROOT), "own-read-outside-")), "outside.md");
  try {
    fs.writeFileSync(outside, "outside\n");
    ok(code(() => coreText(path.relative(CORE_ROOT, outside))) === "ENOTOWN", "and nothing out of it, a file that stands there refused");
  } finally { if (beside) fs.rmSync(beside, { recursive: true, force: true }); }
}

{
  const dir = scratchDir("own-read-input-"), run = text => { const f = path.join(dir, "input"); fs.writeFileSync(f, text); const fd = fs.openSync(f, "r"); try { return String(inputText({ bound: 8, from: fd }).length); } catch (e) { return e.code; } finally { fs.closeSync(fd); } };
  ok(run("12345678") === "8" && run("") === "0" && run("123456789") === "ENOTOWN", "the standard input, here a descriptor in its place, is read within its bound, and refused past it");
  ok(MIB === 1 << 20, "the bound where none is given is a mebibyte");
}

{
  // (where the system names an open file, Linux, where it lies is read from the descriptor: a file open outside the root
  // is outside whatever its name now leads to; elsewhere the path's own look stands alone)
  const top = scratchDir("own-read-open-"), away = scratchDir("own-read-open-away-");
  fs.writeFileSync(path.join(top, "in.md"), "in\n"); fs.writeFileSync(path.join(away, "out.md"), "out\n");
  const inside = fs.openSync(path.join(top, "in.md"), "r"), outside = fs.openSync(path.join(away, "out.md"), "r");
  try {
    const linux = process.platform === "linux";
    ok(openedInside(inside, top) && openedInside(outside, top) === !linux && openedInside(outside, away),
      "a file open is read as inside the root where it lies there, and, where the system names an open file, as outside it where it lies elsewhere");
    fs.unlinkSync(path.join(top, "in.md"));
    ok(openedInside(inside, top) === !linux, "and a file removed while open, where the system names it so, as inside no root");
  } finally { fs.closeSync(inside); fs.closeSync(outside); }
}

done("the one reader of the core's scripts");
