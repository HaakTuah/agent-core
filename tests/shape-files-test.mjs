// #3237: when Git cannot start with the configured pathspecs, refuse the whole list
// with a private explanation. One oversized argument reaches that limit on Linux too.
import { configProject, thrown } from "../scripts/hostile.mjs";
import { mended } from "../scripts/mend.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { lsFiles } from "../scripts/shape-files.mjs";

const { ok, done } = tally();
const { p } = configProject("shape-pathspecs");
const list = spec => lsFiles(["a.md", spec], p);
ok(list("private-missing").join() === "a.md", "a supported pathspec list keeps its match");
const long = thrown(() => list("private-" + "x".repeat(1 << 21)));
ok(mended(long) && /git ls-files.*command line.*Mend: .*shorten.*pathspecs/u.test(long) && !long.includes("private-"),
  "one oversized argument refuses the whole list and explains the command length limit privately");
const invalid = thrown(() => list(":(private-magic)folder"));
ok(mended(invalid) && invalid.includes("incomplete") && !/private-|command line/u.test(invalid), "a Git failure is distinct from an argument limit");
done("shape listing at the command length limit");
