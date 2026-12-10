// Tests what a run of Stryker measures, as scripts/stryker-choice.mjs says it (#2425): the name of a file as Stryker
// is told it, the lines told as the plug-in reads them, the comparison of a file and a place with them, the files told
// that Stryker never read, and the two refusals: of lines told that are not counted as the parser counts, and of a file
// never read. The run with Stryker itself, of files whose names hold a pattern's marks, is in
// tests/stryker-test.mjs (with --tool).
//
//   node tests/stryker-choice-test.mjs
import fs from "node:fs";
import path from "node:path";
import { partsOf } from "../scripts/mutate.mjs";
import { chosen, linesOf, miscounted, notTaken, told, untaken } from "../scripts/stryker-choice.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500).replace(/\n/g, "\n     ")}`}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const scratch = scratchDir("stryker-choice-test-");

try {
  // ---- a name as Stryker is told it: nothing in it but the plain alphabet and ?, each character at its place ----
  const names = ["src/[a].mjs", "!src/a.mjs", "src/a.mjs:2-4", "src/a\nsrc/b.ts", "src/{a,b}/+(c)|@d.mjs", "src/a*?.mjs", "src\\a.mjs", "src/a b#~é😀.mjs", "src/a\r\0\t.mjs", "#a.mjs", "src/a^$'\"`=%&;<>,.mjs"];
  ok(names.every(f => /^[A-Za-z0-9._/?-]*$/.test(told(f)) && told(f).length === f.length && [...told(f)].every((c, i) => c === "?" || c === f[i])) && told("src/a-b_c.D9/.e.mjs") === "src/a-b_c.D9/.e.mjs" && told("src/[a].mjs") === "src/?a?.mjs" && told("a😀.mjs") === "a??.mjs",
    "a name is told Stryker in letters, digits and . _ - / alone, each other character, a line break too, as ? (two for a character that takes two units), and a plain name as it is", JSON.stringify(names.map(told)));

  // ---- the lines told, as the plug-in reads them ----
  ok(same(linesOf(partsOf(["src/a.mjs:2-4,src/[a].mjs", "src/a.mjs:9-9"]), ["src/a.mjs", "src/[a].mjs"]), { "src/a.mjs": [[2, 4], [9, 9]], "src/[a].mjs": [[1, Infinity]] })
    && same(linesOf(partsOf(["src/a.mjs:2-4"]), ["src/b.mjs"]), { "src/b.mjs": [] })
    && JSON.stringify(linesOf(null, ["__proto__", "a\nb.ts"])) === '{"__proto__":[[1,null]],"a\\nb.ts":[[1,null]]}',
    "the lines told are handed the plug-in as data, each file by its name whole, one told whole from line 1 on, and no file but those the run measures");

  // ---- the comparison (a file is found by its name as written, one named as a property every object is born with too) ----
  const pick = chosen({ "src/a.mjs": [[2, 3], [7, null]], "src/[a].mjs": [[1, null]] }), place = (first, last = first) => ({ start: { line: first, column: 1 }, end: { line: last, column: 9 } });
  ok(pick.told("src/a.mjs") && pick.told("src/[a].mjs") && !pick.told("src/b.mjs") && !pick.told("src/a") && !pick.told("constructor") && !pick.told("__proto__") && !pick.within("constructor", place(1)) && !pick.touches("toString", place(1)),
    "a file the run was told is found by its name as written, and no other is");
  ok(pick.within("src/a.mjs", place(2, 3)) && pick.within("src/a.mjs", place(9, 400)) && !pick.within("src/a.mjs", place(1, 2)) && !pick.within("src/a.mjs", place(3, 4)) && !pick.within("src/a.mjs", place(2, 7)) && !pick.within("src/a.mjs", place(5)) && pick.within("src/[a].mjs", place(1, 99)),
    "a place lies within the lines told where one run of them holds it whole");
  ok(pick.touches("src/a.mjs", place(1, 2)) && pick.touches("src/a.mjs", place(3, 9)) && pick.touches("src/a.mjs", place(1, 99)) && !pick.touches("src/a.mjs", place(1)) && !pick.touches("src/a.mjs", place(4, 6)) && !pick.touches("src/b.mjs", place(2)),
    "a place touches the lines told where it shares a line with one run of them");
  const whole = chosen(JSON.parse(JSON.stringify(linesOf(null, ["__proto__"]))));
  ok(whole.told("__proto__") && whole.within("__proto__", place(1, 9)) && !whole.told("constructor"), "a file whose name every object holds is told, and compared, like any other, through the file the lines are written in");

  // ---- the files told that Stryker never read ----
  const tookAt = path.join(scratch, "took");
  fs.writeFileSync(tookAt, ["src/a.mjs", "src/l\na.mjs"].map(f => `${JSON.stringify(f)}\n`).join(""));
  ok(same(notTaken(["src/a.mjs", "src/l\na.mjs", "src/c.mjs", "src/l"], tookAt), ["src/c.mjs", "src/l"]) && same(notTaken(["src/a.mjs"], tookAt), []) && same(notTaken(["x.mjs"], path.join(scratch, "no-took")), ["x.mjs"]),
    "a file told that Stryker never handed the plug-in is found, by its name whole, a line break in it too; where the plug-in wrote none, each is");
  const no = untaken(["src/a.mjs", "src/c.mjs", "src/l"], tookAt), mended = r => r.what.length > 0 && !/Mend:/.test(r.what) && r.mend.length > 0;
  ok(untaken(["src/a.mjs", "src/l\na.mjs"], tookAt) === null && mended(no) && no.what.includes('"src/c.mjs", "src/l"') && !no.what.includes('"src/a.mjs"') && /in them was/.test(no.what) && /in it was/.test(untaken(["src/c.mjs"], tookAt).what),
    "a run in which every file told was read is refused nothing; one that read none of a file is refused, naming each such file and no other, with the mend", JSON.stringify(no));

  // ---- lines told of a file whose lines git and the parser count differently ----
  const texts = { "lf.mjs": "a;\nb;\n", "crlf.mjs": "a;\r\nb;\r\n", "cr.mjs": "a;\nb;\rc;\n", "ls.mjs": "a;\n'\u2028';\n", "ps.mjs": "/*\u2029*/a;\n", "other.mjs": "a;\u0085\f\vb;\n" };
  const all = Object.keys(texts), lined = partsOf(all.map(f => `${f}:1-1`)), odd = miscounted(lined, texts);
  ok(miscounted(null, texts) === null && miscounted(partsOf(all), texts) === null && miscounted(partsOf(["lf.mjs:1-2", "crlf.mjs:2-2", "other.mjs:1-1", "gone.mjs:1-1"]), texts) === null,
    "no run is refused for its lines where none are told, where each file is told whole, or where each line told ends by LF or CRLF");
  ok(mended(odd) && ["\"cr.mjs\" (its line 2)", "\"ls.mjs\" (its line 2)", "\"ps.mjs\" (its line 1)"].every(f => odd.what.includes(f)) && !/lf\.mjs|other\.mjs/.test(odd.what)
    && miscounted(partsOf(["ls.mjs:2-99999"]), texts) !== null && miscounted(partsOf(["lf.mjs", "ps.mjs,ps.mjs:3-4"]), texts) !== null,
    "lines told of a file that holds a lone CR, U+2028 or U+2029 are refused, naming each such file and the line of its first, with the mend", JSON.stringify(odd));
} finally { fs.rmSync(scratch, { recursive: true, force: true }); }

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;
