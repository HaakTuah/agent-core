// Tests what a failure of a check says (mend.mjs), and holds that each check of the core has a test that reads its
// failures for their mend (core-changes/projects.md, "A check that fails says the mend"; #254): every script a workflow of the core or
// of the starter kit names, and every workflow with a step that fails by itself, is a check below with its test, or is
// listed with why it fails no pull request; and each check's test calls mended() of mend.mjs. A new check, or a test
// that stops reading the mend, fails here. It holds too that each file git tracks is claimed by a line of the inventory
// of the core's parts (INVENTORY.md; #534, point 4) or left out there with its reason (#593, point 2), that each file
// a line there names is there, and that a line recording a trial says which of the part's bugs the tool read (#593,
// point 7), the inventory read whole through scripts/inventory.mjs: each folder of inventory/ named in INVENTORY.md,
// and no part's line written in INVENTORY.md itself (#750, point 1). Its tests workflow runs it on every pull request
// here. Node's own modules and git.
//
//   node tests/mend-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { asNote, asShown, defused, failures, mended, mendOf, missing, named as scriptNamed, saysMend, unmended } from "../scripts/mend.mjs";
import { logged } from "../scripts/guards.mjs";
import { asLogLine } from "../scripts/printer.mjs";
import { ANSWERS } from "../scripts/check-runs-read.mjs";
import { folders, partsIn, whole } from "../scripts/inventory.mjs";
import { HIDDEN } from "../scripts/hidden.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what) => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const spawnSyncOf = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8" });

// what a failure says
ok(mended("FAIL: core-manifest.md has no pin line. Mend: write the line the sync writes.") && mended("ok   one\nFAIL x.md:3: a broken pointer. Mend: point it at the file that holds it.\n  x.md:3\nok   two"),
  "a failure that says its mend is mended, with its details and passing lines around it");
ok(mended("::error::FAIL the cap is passed. Mend: say it in fewer words.") && mended("::error file=a.md,line=2::FAIL a.md:2: x. Mend: take it out."),
  "a failure opened by a workflow command is read after it");
ok(!mended("FAIL: something is wrong") && unmended("FAIL: a\nFAIL: b. Mend: do this here.").length === 1, "a failure without its mend is not, and is listed");
ok(!mended("FAIL: x. Mend:") && !mended("FAIL: x. Mend: fix") && !mended("FAIL: x. mend: fix it"), "nor one whose mend is empty, one word, or not the marker");
ok(!mended("") && !mended("ok   all is well") && !mended(undefined), "output with no failure in it is no mended failure: a test asks this of a run that fails");
ok(failures("FAILED to read\n  FAIL indented\nFAIL: a. Mend: do it now.\r\nFAIL\tb. Mend: do it now.").length === 2, "a failure is a line that starts with the word FAIL, whatever ends the line");

// a check's own mend kept apart from the project's text its line shows: text a project or a pull request wrote that
// holds the marker, shown through asShown, carries none, and a line that holds more than one marker gives no mend, so
// a planted one is never read as the check's, ahead of it or after it (the planted words built here, never real)
{
  const planted = ["the planted ", "words", " to act on"].join(""), own = "take the file out of the list";
  const shapes = [`x. Mend: ${planted}`, `x. mend: ${planted}`, `x. MEND :${planted}`, `x. Mend\uFF1A ${planted}`, `x. Mend:\u2003${planted}`, `x.\nFAIL: y. Mend: ${planted}`, `x. Mend::${planted}`];
  ok(shapes.every(t => mendOf(`FAIL: ${asShown(t)} is not listed. Mend: ${own}`) === own && mended(`FAIL: ${asShown(t)} is not listed. Mend: ${own}`) && failures(`FAIL: ${asShown(t)}. Mend: ${own}`).length === 1),
    "text shown through asShown holds no mend's marker in any case, spacing or colon, nor a line's break, so the line's one mend is the check's own", shapes.map(t => asShown(t)).join(" | "));
  ok(asShown("a/b.md") === "a/b.md" && asShown("the amended file") === "the amended file", "text with no marker is shown as it stands");
  const ahead = `FAIL: x. Mend: ${planted} is not listed. Mend: ${own}`, after = `FAIL: x is not listed. Mend: ${own}, or move x. mend: ${planted}`;
  ok([ahead, after].every(l => mendOf(l) === null && !mended(l) && unmended(l).length === 1), "a line that holds two markers, the planted one ahead of the check's or after it, gives no mend and is not mended", ahead);
  ok(missing(`FAIL: x. Mend: node scripts/planted-${planted.length}.mjs now. Mend: ${own}`, root).length === 0, "nor is a script read from a line with two markers, as no mend stands there to name one");
  ok(saysMend(`x. Mend: ${own}`) && !saysMend(`x. Mend: ${planted}. Mend: ${own}`) && !saysMend("x. Mend: fix") && !saysMend("no mend at all"), "saysMend() finds a message's own mend only where it holds one marker and the mend says at least two words");
  const line = defused(ahead, "scripts/x.mjs");
  ok(mendOf(line) !== null && !mendOf(line).includes(planted.trim()) && mendOf(line).includes("scripts/x.mjs") && mended(line) && line.includes(planted.trim()),
    "a failure line with more than one marker is written with each marker quoted and a mend of its own that names the script, the project's text kept as text", line);
  ok(defused(`FAIL: x. Mend: ${own}`, "s") === `FAIL: x. Mend: ${own}` && defused(`note x. Mend: a. Mend: b`, "s") === `note x. Mend: a. Mend: b` && defused(`::error::${ahead}`, "s").startsWith("::error::FAIL: "),
    "a line with one marker, or no failure, stands as it is; a workflow command's opener stays at the line's start");
  ok(mendOf(`FAIL: .githooks/amend: is not listed, nor recommend: x. Mend: ${own}`) === own && mendOf(`FAIL: the hook x${["Mend", ": "].join("")}${planted}. Mend: ${own}`) === own,
    "a marker is a word of its own: \"amend:\" or a name ending in \"mend\" before a colon is none, and the mend is read at the one marker, never at the same letters inside a word");
  const blank = ["\u3164", "\u115F", "\u1160", "\u00E9"].map(c => `${c}Mend: ${planted}`);
  ok(blank.every(t => !asShown(t).includes("Mend:")) && blank.every(t => mendOf(`FAIL: the hook ${t} is not listed. Mend: ${own}`) === null),
    "a letter beyond ASCII before the word, one that shows as blank among them, leaves it a marker: shown quoted, and counted", blank.map(asShown).join(" | "));
  const broken = ["\n", "\r", "%"].map(c => `x${c}Mend: ${planted}`);
  ok(broken.every(t => !asShown(t).includes("Mend:")) && broken.every(t => defused(`FAIL: the hook ${logged(t)} is not listed. Mend: ${own}`, "s").includes("find this failure")),
    "a marker after a line's break or a \"%\", which the log writes as %0A, %0D or %25, is still one: shown quoted, and counted", broken.map(asShown).join(" | "));
  ok(mendOf(`FAIL: ${asShown("tools/mend")}: is not listed. Mend: ${own}`) === own && mendOf(`FAIL: ${asShown("/work/Mend ")}: x. Mend: ${own}`) === own && asShown("tools/amend") === "tools/amend",
    "a shown value that ends in the word \"mend\" is quoted, so the check's own colon after it makes no marker", asShown("tools/mend"));
  const disguised = ["Ｍｅｎｄ：", "Me​nd:", "Mend⁠:", "Me­nd:", "Mendː", "Mendꓽ", "\u{1D40C}end:", "ㅤMend:",
    "Me͏nd:", "Mend️:", "Me\u{E0100}nd:", "Mend᠋:", "Me឴nd:", "Mend⠀:", "Mend܃", "Mend܄", "Mendः", "Mendઃ", "Mend᠃", "Mend᠉", "Mend፡",
    "Меnԁ:", "ΜΕΝᎠ:", "ꓟꓰꓠꓓ:", "ᎷᎬոᑯ:",
    "ᴍᴇɴᴅ:", "ⲘеⲚd:", "Ϻend:", "ᗰeᥒᗪ:", "Mⴹnᗞ:", "ꮇҽnᏧ:", "M℮nꓒ:", "M\u1971nd:", "m\u1971nd:",
    "M\u20ACnd:", "Me\u2229d:", "M\u2208nd:", "M\u220And:", "Men\u2202:", "\u20A5end:", "Men\u20AB:", "M\u02DBnd:", "Men\u{10303}:", "\u{1F642}\u{1F642}\u{1F642}\u{1F642}:"].map(m => `x ${m} ${planted}`);
  ok(disguised.every(t => mendOf(`FAIL: ${asShown(t)}. Mend: ${own}`) === own),
    "a marker with a character that shows as nothing in or after it, a colon that reads as one, or letters of another script that read as its own, is shown as no marker", disguised.map(asShown).join(" | "));
  ok(disguised.every(t => mendOf(`FAIL: ${t}. Mend: ${own}`) === null),
    "such a marker in a failure's line is counted, so the check's own mend cannot be told from it", disguised.filter(t => mendOf(`FAIL: ${t}. Mend: ${own}`) !== null).join(" | "));
  const turned = ["\u202E:dneM\u202C", "\u2067:dneM\u2069", "\u202B\u202D:dneM\u202C\u202C", "\u2066\u2068:dneM\u2069\u2069", "\u200F:dneM\u200E"].map(m => `x ${m} ${planted}`);
  const direction = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
  ok(turned.every(t => mendOf(`FAIL: ${t}. Mend: ${own}`) === own && saysMend(`FAIL: ${t}. Mend: ${own}`)),
    "a line holding direction controls is read as written: its one marker the check's, its mend the check's own", turned.join(" | "));
  ok(turned.every(t => [asShown(t), logged(t), defused(`FAIL: ${t}. Mend: ${own}`, "s"), asLogLine(`FAIL: ${t}. Mend: ${own}`, "")].every(shown => !direction.test(shown) && shown.includes("\\u{"))),
    "a direction control is shown as an escape, in a project's text a failure shows, in a failure's line under guard() and in the printer's", turned.map(asShown).join(" | "));
  ok(defused("FAIL: a\u200Bb\u00ADc. Mend: x y\r") === "FAIL: a\\u{200B}b\\u{AD}c. Mend: x y\r" && defused("ok a\u202Eb") === "ok a\u202Eb" && defused("FAIL: a\tb. Mend: x y") === "FAIL: a\tb. Mend: x y",
    "a failure's line shows each other format character as an escape, its tab and its line's end kept; a line that is no failure stands as it is");
  ok(["Ошибка: x", "ａｂｃｄ: x", "étudier: x", "domᴇnd: x"].every(t => asShown(t) === t && mendOf(`FAIL: ${t}. Mend: ${own}`) === own),
    "a word of other letters before a colon is no marker, nor a lookalike word inside a longer one: shown as written, and not counted");
  ok(asShown("Men\u{10303}: x") === '"Men\u{10303}": x' && asShown("\u{1D40C}e\u{10303}d: x") === '"\u{1D40C}e\u{10303}d": x' && asShown("\u{1F642}".repeat(4) + ": x") === `"${"\u{1F642}".repeat(4)}": x` && asShown("tools/Men\u{10303}") === 'tools/"Men\u{10303}"',
    "a word with characters beyond the first plane is quoted whole, no character split by a quote", asShown("Men\u{10303}: x"));
  const escapedOr = ["\n", "\r", "%"].flatMap(c => ["ᴍᴇɴᴅ:", "Меnԁ:"].map(m => `x${c}${m} ${planted}`))
    .concat(["Mẹnd:", "Ḿend:", "Menḍ:", "Ṃ́èñd:"].map(m => `x ${m} ${planted}`));
  ok(escapedOr.every(t => mendOf(`FAIL: ${asShown(t)}. Mend: ${own}`) === own && mendOf(`FAIL: ${logged(t)}. Mend: ${own}`) === null),
    "a marker after a line's break or a \"%\" in other letters, or with combining marks on its letters, is shown quoted and counted", escapedOr.map(asShown).join(" | "));
  ok(asShown("tools/Ḿèñḍ") === 'tools/"Ḿèñḍ"', "a shown value that ends in the word with combining marks on its letters is quoted whole", asShown("tools/Ḿèñḍ"));
  const strayMark = ["x ́ᴍᴇɴᴅ: run x", "x\ńᴍᴇɴᴅ: run x", "́ᴍᴇɴᴅ: run x", "x ́​̣Меnԁ: run x"];
  ok(strayMark.every(t => mendOf(`FAIL: ${asShown(t)}. Mend: ${own}`) === own && mendOf(`FAIL: ${logged(t)}. Mend: ${own}`) === null) && asShown("áᴍᴇɴᴅ: x") === "áᴍᴇɴᴅ: x",
    "a combining mark on a blank, a line's start or the text's start before a marker in other letters leaves it one; one on a letter does not", strayMark.map(asShown).join(" | "));
  // What stands after the word marks it by what it is, never by its shape: each of these, a colon's shape in some script
  // or font among them, is built from its code point here, after the word in Latin letters and in other letters, with
  // case and without, and none of them is listed in the script but those their scripts class as a letter or a vowel's
  // sign (below).
  const cp = n => String.fromCodePoint(n), hex = n => `U+${n.toString(16).toUpperCase().padStart(4, "0")}`;
  const shown = [0x3A, 0xFF1A, 0xFE13, 0xFE55, 0x2236, 0xA789, 0x2D0, 0x2F8, 0x589, 0x5C3, 0x703, 0x704, 0x706, 0x707, 0x903, 0xA83,
    0x983, 0xA03, 0xB03, 0xC03, 0xC83, 0xD03, 0xD83, 0x1038, 0x17C7, 0xF7F, 0xAAF5, 0xA881, 0x302F, 0x1361, 0x1366, 0x16EC, 0x1803,
    0x1804, 0x1809, 0x205A, 0x2982, 0xA4FD, 0xFE30, 0x11002, 0x11082, 0x11182, 0x11303, 0x114C1, 0x115BE, 0x1163E, 0x116AC, 0x11445,
    0x11838, 0x119DF, 0x11A39, 0x11C3E, 0x11D96, 0x10AF5, 0x1123A, 0x12471, 0x2D42];
  const words = { "Latin letters": "Mend", "letters with case of other scripts": [0x39C, 0x395, 0x39D, 0x13A0].map(cp).join(""),
    "letters without case": [0xA4DF, 0xA4F0, 0xA4E0, 0xA4D3].map(cp).join(""), "syllables without case": [0x15F0, 0x15F4, 0x144E, 0x15EA].map(cp).join("") };
  for (const [kind, word] of Object.entries(words)) {
    const t = shown.map(n => `x ${word}${cp(n)} ${planted}`), missed = t.filter(l => mendOf(`FAIL: ${l}. Mend: ${own}`) !== null || mendOf(`FAIL: ${asShown(l)}. Mend: ${own}`) !== own || !asShown(l).includes(`"${word}"`));
    ok(missed.length === 0, `each of ${shown.length} characters that may show as a colon, after the word in ${kind}, makes it a marker: counted, and shown quoted`, missed.map(l => hex([...l][word.length + 2].codePointAt(0))).join(" "));
  }
  // a colon that its script classes as a letter or a vowel's sign, after four letters of its own block, makes the word a
  // marker; each other spacing mark of that block, a vowel's sign, after the same letters does not (Hangul's tone marks,
  // which carry no word of its letters on, aside)
  const block = n => Array.from({ length: 256 }, (_, k) => cp((n >> 7 << 7) + k));
  const ownBlock = shown.filter(n => /^[\p{Lo}\p{Mc}]$/u.test(cp(n)))
    .map(n => [n, block(n).filter(c => /^\p{Lo}$/u.test(c) && c !== cp(n)).slice(0, 4).join("")]).filter(([, w]) => [...w].length === 4);
  const unmarked = ownBlock.filter(([n, w]) => mendOf(`FAIL: x ${w}${cp(n)} ${planted}. Mend: ${own}`) !== null || !asShown(`x ${w}${cp(n)} y`).includes(`"${w}"`));
  ok(ownBlock.length >= 20 && unmarked.length === 0, `each of ${ownBlock.length} colons classed as a letter or a vowel's sign, after a word in letters of its own block, makes it a marker`, unmarked.map(([n]) => hex(n)).join(" "));
  const signs = ownBlock.flatMap(([n, w]) => block(n).filter(c => /^\p{Mc}$/u.test(c) && !shown.includes(c.codePointAt(0)) && c.codePointAt(0) >> 7 === n >> 7 && !/^\p{Script=Hangul}$/u.test(c)).map(c => `x ${w}${c} y`));
  ok(signs.length > 50 && signs.every(t => asShown(t) === t), `each of ${signs.length} other spacing marks, a vowel's sign, after such a word is shown as written`, signs.filter(t => asShown(t) !== t).join(" | "));
  const firstSign = n => block(n).find(c => /^\p{Mc}$/u.test(c) && !shown.includes(c.codePointAt(0)) && c.codePointAt(0) >> 7 === n >> 7);
  const signed = ownBlock.filter(([n]) => firstSign(n)).flatMap(([n, w]) => [`x ${w}${firstSign(n)}${cp(n)} ${planted}`, `x ${w}${firstSign(n)}: ${planted}`]);
  ok(signed.length >= 40 && signed.every(t => mendOf(`FAIL: ${t}. Mend: ${own}`) === null && mendOf(`FAIL: ${asShown(t)}. Mend: ${own}`) === own),
    `after such a word that ends in a vowel's sign, a colon makes it a marker, as the sign is read with the letter it stands on (${signed.length} cases)`);
  const letterLike = [0x2D42, 0x13A0, 0x661, 0x2460, 0x3002];
  ok(letterLike.every(n => mendOf(`FAIL: x Mend${cp(n)} ${planted}. Mend: ${own}`) === null && asShown(`x Mend${cp(n)} ${planted}`).includes('"Mend"')),
    "after the word in Latin letters any character beyond ASCII makes it a marker, a letter or digit of another script that may be drawn as a colon too");
  ok(mendOf(`FAIL: x ${words["letters with case of other scripts"]}${cp(0x2D42)} ${planted}. Mend: ${own}`) === null,
    "after the word in letters with case, a letter without case makes it a marker, as it may be drawn as a colon");
  const chained = `x Mend${words["letters with case of other scripts"]}${words["letters without case"]}${cp(0xA4FD)} ${planted}`;
  ok(mendOf(`FAIL: ${asShown(chained)}. Mend: ${own}`) === own, "a marker that starts where a quoted one ends is quoted too, until none is left", asShown(chained));
  // a word written right to left shows what stands before it, in a run the line shows so, on its right
  const rtl = [0x5DD, 0x5E0, 0x5E2, 0x5DE].map(cp).join(""), alef = cp(0x5D0);
  const turnedRun = [`${alef}: ${rtl} ${planted}`, `${alef}:${rtl}`, `${alef} 1: ${rtl} x`];
  ok(turnedRun.every(t => mendOf(`FAIL: ${t}. Mend: ${own}`) === null && mendOf(`FAIL: ${asShown(t)}. Mend: ${own}`) === own),
    "a word in letters written right to left, after a colon in a run the line shows right to left, is a marker: counted, and shown quoted", turnedRun.map(asShown).join(" | "));
  ok(mendOf(`FAIL: x: ${rtl} y. Mend: ${own}`) === own && asShown(`x: ${rtl} y`) === `x: ${rtl} y` && mendOf(`FAIL: ${asShown(`${rtl} y`)}. Mend: ${own}`) === own,
    "after a colon the line shows left to right, it is none, and one that starts a shown text is quoted, as a colon the check writes may stand before it");
  const numbered = [`${rtl}1: ${planted}`, `${rtl} 1: ${planted}`, `${rtl}${cp(0x661)}: ${planted}`, `${rtl}1%: ${planted}`, `${rtl}1.5: ${planted}`, `${rtl}1,5: ${planted}`, `${rtl}1/5: ${planted}`];
  ok(numbered.every(t => mendOf(`FAIL: x ${t}. Mend: ${own}`) === null && mendOf(`FAIL: ${asShown(`x ${t}`)}. Mend: ${own}`) === own) && asShown(`x ${rtl} 12 apples`) === `x ${rtl} 12 apples`,
    "a word in letters written right to left, then a number, then a colon, is a marker, as a line shows the number on its other side; one a letter follows is none", numbered.map(asShown).join(" | "));
  ok(["read the \u201Cend\u201D of it", "a mend\u2019s word", "(mend) x"].every(t => mendOf(`FAIL: ${t}. Mend: ${own}`) === own && asShown(t) === t),
    "a quote or bracket is no letter of the word and no mark after it");
  const between = `${cp(0x60C)} 1 `.repeat(500), carried = `${cp(0x60C)} ${rtl} ${cp(0x661)}`;
  ok(mendOf(`FAIL: ${alef}${between}${carried}. Mend: ${own}`) === null && mendOf(`FAIL: x${between}${carried}. Mend: ${own}`) === own,
    "the run is read from the letter nearest before the mark, however far back it stands: one written right to left makes the word a marker, one written left to right does not");
  const plain = ["\u0928\u092E\u0938\u094D\u0915\u093E\u0930 \u092A\u094D\u0930\u0927\u093E\u0928\u092E\u0902\u0924\u094D\u0930\u0940", "\u0645\u0644\u0641: \u062A\u062D\u0645\u064A\u0644 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A", "\u043F\u0440\u0438\u0432\u0435\u0442 \u043C\u0438\u0440, x", "m\u00F8te.md"].map(t => JSON.parse(`"${t}"`));
  ok(plain.every(t => asShown(t) === t), "words of other scripts with no marker, a vowel's sign on a letter among them, are shown as written", plain.map(asShown).join(" | "));
  ok(["xःᴍᴇɴᴅ: run x", "xઃМеnԁ: run x"].every(t => mendOf(`FAIL: ${asShown(t)}. Mend: ${own}`) === own && mendOf(`FAIL: ${t}. Mend: ${own}`) === null),
    "a mark that is a colon of the class before a marker in other letters starts a word, as a colon does");
  ok(["%0Bmend: x", "%20mend: x", "ſmend: x", "Kmend: x"].every(t => mendOf(`FAIL: ${t}. Mend: ${own}`) === own),
    "only the last of an escape logged() writes starts a word: after another escape, or a letter that case folding reads as ASCII, \"mend:\" is none");
  const styled = ["Ｍｅｎｄ：", "\u{1D40C}end:", "M\u{1D41E}\u{1D427}d︓", "ⓜend:"].map(m => `ﬁ ① x ${m} ${planted} Ⅷ`);
  ok(styled.every(t => mendOf(`FAIL: ${asShown(t)}. Mend: ${own}`) === own && /^ﬁ ① x "/u.test(asShown(t)) && asShown(t).endsWith(` ${planted} Ⅷ`)),
    "a marker written in fullwidth or styled letters is quoted where it is shown, the rest of the text shown as written", styled.map(asShown).join(" | "));
  const styledBefore = ["①", "²", "ⓐ", "ᵃ", "ª", "Ⅰ", "\u{1D41A}", "ａ", "ⓜ"].map(c => `${c}Mend: ${planted}`);
  ok(styledBefore.every(t => !asShown(t).includes("Mend:") && mendOf(`FAIL: ${t}. Mend: ${own}`) === null) && asShown("tools/ｍｅｎｄ") === 'tools/"ｍｅｎｄ"',
    "a word starts after any character beyond ASCII as it is written, a styled letter or digit too, so a marker after one is shown quoted and counted; one that ends a shown value is quoted", styledBefore.map(asShown).join(" | "));
  const hidden = `tools/M${"\u034F".repeat(100)}e${"\uFE00".repeat(100)}nd${"️".repeat(100)} ⠀`;
  ok(mendOf(`FAIL: ${asShown(hidden)}: is not listed. Mend: ${own}`) === own && asShown(hidden).startsWith('tools/"M'),
    "a shown value that ends in the word, with characters that show as nothing in it and blanks after it, is quoted however many there are");
  const shownOwn = `the hook ${asShown(`x. Mend: ${planted}`)} is not listed. Mend: ${own}`;
  ok(asNote(shownOwn) === `the hook ${asShown(`x. Mend: ${planted}`)} is not listed. To mend: ${own}` && asNote("no mend at all") === "no mend at all",
    "asNote() says a failure as a note by its own marker alone, the last, the project's text it shows kept as asShown wrote it", asNote(shownOwn));
  ok(mendOf(asLogLine(ahead, "")) === mendOf(defused(ahead)) && mendOf(asLogLine(ahead, "")) !== null, "the printer writes such a line into a step's log as defused() does", asLogLine(ahead, ""));
  const dir = scratchDir("mend-guard-"), script = path.join(dir, "check.mjs");
  fs.writeFileSync(script, `import { guard } from ${JSON.stringify(pathToFileURL(path.join(root, "scripts", "mend.mjs")).href)};\nif (guard(import.meta.url)) { console.log(${JSON.stringify(ahead)}); process.stderr.write(${JSON.stringify(after + "\n")}); throw new Error(${JSON.stringify(`x. Mend: ${planted}. Mend: ${own}`)}); }\n`);
  const r = spawnSyncOf(process.execPath, [script]);
  const out = `${r.stdout}${r.stderr}`;
  ok(failures(out).length === 3 && failures(out).every(l => mendOf(l) !== null && !mendOf(l).includes(planted.trim())) && mended(out), "a check under guard() prints no line whose mend is a planted one, its output and its errors alike, an error it did not catch too", out);
  fs.rmSync(dir, { recursive: true, force: true });
}

// the checks of the core and their tests
const CHECKS = {
  "scripts/copies.mjs": "tests/init-test.mjs",
  "scripts/pointers.mjs": "tests/pointers-test.mjs",
  "scripts/install.mjs": "tests/packages-test.mjs",
  "scripts/reading-size.mjs": "tests/init-test.mjs",
  "scripts/read-total.mjs": "tests/read-total-test.mjs",
  "scripts/workflows.mjs": "tests/workflows-test.mjs",
  "scripts/licences.mjs": "tests/licence-scan-test.mjs",
  "scripts/exact-versions.mjs": "tests/exact-versions-test.mjs",
  "scripts/lookup.mjs": "tests/lookup-test.mjs",
  "scripts/week-wait.mjs": "tests/packages-test.mjs",
  "scripts/agent-tools.mjs": "tests/agent-tools-list-test.mjs",
  "scripts/licence-installed.mjs": "tests/licence-installed-test.mjs",
  "scripts/nuget.mjs": "tests/nuget-test.mjs",
  "scripts/nuget-fetch.mjs": "tests/nuget-fetch-test.mjs",
  "scripts/code-scan.mjs": "tests/code-scan-test.mjs",
  "scripts/pr-description.mjs": "tests/pr-description-test.mjs",
  "scripts/checks.mjs": "tests/checks-test.mjs",
  "scripts/security-review.mjs": "tests/security-review-test.mjs",
  "scripts/code-review-wait.mjs": "tests/code-review-wait-test.mjs",
  "scripts/size.mjs": "tests/size-test.mjs",
  "scripts/model-check.mjs": "tests/model-check-test.mjs",
  "scripts/queue.mjs": "tests/queue-test.mjs",
  "scripts/general.mjs": "tests/general-test.mjs",
  "scripts/pattern.mjs": "tests/pattern-test.mjs",
  "scripts/own-modules.mjs": "tests/own-modules-test.mjs",
  "scripts/tests-named.mjs": "tests/tests-named-test.mjs",
  "scripts/tests-run.mjs": "tests/tests-run-test.mjs",
  "scripts/manifest-reads.mjs": "tests/manifest-reads-test.mjs",
  "scripts/holders.mjs": "tests/holders-test.mjs",
  "scripts/hidden.mjs": "tests/hidden-test.mjs",
  "scripts/entry-files.mjs": "tests/entry-files-test.mjs",
  "scripts/tools-offer.mjs": "tests/tools-offer-test.mjs",
  "scripts/own-skills.mjs": "tests/kit-skills-test.mjs",
  "scripts/reading.mjs": "tests/reading-role-test.mjs",
  "scripts/select.mjs": "tests/select-test.mjs",
  "scripts/shape.mjs": "tests/shape-runs-test.mjs",
  "scripts/choices.mjs": "tests/choices-check-test.mjs",
  "scripts/strength.mjs": "tests/strength-test.mjs",
  "scripts/bug-fails-first.mjs": "tests/bug-fails-first-test.mjs",
  ".github/workflows/own-description.yml": "tests/own-description-test.mjs",
  "scripts/lint.mjs": "tests/lint-test.mjs",
  "scripts/unused.mjs": "tests/unused-test.mjs",
  "scripts/types.mjs": "tests/types-test.mjs",
  ".github/workflows/core.yml": "tests/core-yml-test.mjs",
  // (their own step that fails is the one that reads where the core's copy stands)
  ".github/workflows/copies.yml": "tests/core-path-hooks-test.mjs",
  ".github/workflows/core-moved.yml": "tests/core-path-hooks-test.mjs",
  ".github/workflows/licences.yml": "tests/core-path-hooks-test.mjs",
  ".github/workflows/look.yml": "tests/core-path-hooks-test.mjs",
  ".github/workflows/pr-description.yml": "tests/core-path-hooks-test.mjs",
  ".github/workflows/signatures.yml": "tests/core-path-hooks-test.mjs",
  ".github/workflows/versions.yml": "tests/core-path-hooks-test.mjs",
  ".github/workflows/nuget.yml": "tests/nuget-gate-test.mjs",
  ".github/workflows/personal-terms.yml": "tests/personal-terms-test.mjs",
  ".github/workflows/security-review.yml": "tests/security-review-workflow-test.mjs",
  // (the ready gate fails with a mend if a required job did not pass, #733, #2697)
  ".github/workflows/tests.yml": "tests/workflows-test.mjs",
  // (a step's shell, which fails a step it could not cut the network off for, and says so of one that reached it; #770)
  "scripts/offline.sh": "tests/offline-test.mjs",
};
// what a workflow names that fails no pull request, each with why
const NOT_CHECKS = {
  "scripts/core-moved.mjs": "runs on a schedule, and tells a project the core has moved",
  "scripts/look.mjs": "runs on a schedule, and opens issues",
  "scripts/test-first.mjs": "runs a pull request's new or changed tests on its base and says what each showed, its notes with their mends, and fails nothing (tasks/tests.md, \"A test is seen to fail first\"; #1109)",
  "scripts/issue-terms.mjs": "runs on a schedule, takes the personal terms out of issues and comments, and fails nothing",
  "scripts/lychee.sh": "fetches the link checker the pointer check runs, at set-up, and always exits 0; the check (pointers.mjs) says where it was not fetched",
  "scripts/test-downloads.sh": "fetches, at set-up, what the tests that run with the network cut off need, and always exits 0; the tests that need it fail saying their own mend where it was not fetched",
  "scripts/workflow-tools.sh": "fetches the tools the workflow check runs, at set-up, and always exits 0; the check (workflows.mjs) says where one was not fetched",
  "scripts/versions.mjs": "runs on a schedule, and opens issues",
  "scripts/release.mjs": "cuts a release, started on main by the trial's record merging, by hand or by the daily run that tries a held cut again",
  "scripts/tests-parts.mjs": "picks the jobs a start of the tests by hand that names parts runs: no pull request starts it",
  "scripts/site-publish.sh": "publishes a preview of a pull request's site",
  "scripts/printer.mjs": "runs the script a step names and passes on what it prints as text alone, exiting as that script did; it fails nothing of its own",
  "scripts/nuget-look.sh": "decides whether the NuGet check restores, and fails nothing by itself: checks.mjs runs it, whose test reads its mends",
  "scripts/sync.mjs": "named in core.yml's mends, as what a session runs to mend the copy",
  "scripts/pure-sync.mjs": "run by security-review.yml as a proof alone: where it fails, the sync is not proved pure and the status says its own mend",
  "scripts/pure-revert.mjs": "run by security-review.yml as a proof alone: where it fails, the revert is not proved pure and gets its reviews as any pull request, the status saying its own mend; at a push to main it only sets a pass back to waiting",
  "scripts/clean-merges.mjs": "run by security-review.yml as a proof alone: a merge it does not prove stops a review of an earlier commit, and the status says its own mend",
  "scripts/review-every.mjs": "security-review.yml uses --policy to decide whether to skip power classification and --score-history to request adoption evidence. Without proof the stricter checks apply. The two review checks decide their statuses and give their own mends.",
  "scripts/review-score.mjs": "security-review.yml dates the first merge of this module. Only the status checks run its policy and give its mends.",
  "scripts/review-marks.mjs": "security-review.yml reads the previous reader's blob ID. Only the installed status checks run the reader and give its mends.",
  "scripts/power.mjs": "security-review.yml uses its output as evidence. Without that proof no later commit counts as light, and paired review uses the conservative classification for files that may run. The review statuses decide what is missing.",
  "scripts/queue-only.mjs": "run by own-security-review.yml as a proof alone: a pull request it does not prove gets its reviews as any other, the job passing and the status saying its own mend",
  ".github/workflows/preview.yml": "publishes a preview of a pull request's site",
  ".github/workflows/release.yml": "cuts a release, started on main by the trial's record merging, by hand or by its daily run where a cut was held, and runs the upgrade test on Windows on main once a day: no pull request runs it",
};

const workflows = [
  ...fs.readdirSync(path.join(root, ".github/workflows")).map(f => `.github/workflows/${f}`),
  ...fs.readdirSync(path.join(root, "setup/template/workflows")).map(f => `setup/template/workflows/${f}`),
];
const unlisted = new Set();
for (const wf of workflows) {
  // each line without its comment: a "#" that starts the line or follows a space
  const code = fs.readFileSync(path.join(root, wf), "utf8").split(/\r?\n/u).map(l => l.replace(/(^|\s)#.*$/u, ""));
  for (const line of code) for (const m of line.matchAll(/scripts\/([a-z0-9-]+\.(?:mjs|sh))/gu)) {
    const name = `scripts/${m[1]}`;
    if (!name.endsWith("-test.mjs") && !(name in CHECKS) && !(name in NOT_CHECKS)) unlisted.add(`${name} (named in ${wf})`);
  }
  if (code.some(l => /(?:^|[;&|{\s])exit\s+(?:1\b|"?\$)/u.test(l)) && !(wf in CHECKS) && !(wf in NOT_CHECKS)) unlisted.add(`${wf} (a step of its own fails)`);
}
ok(unlisted.size === 0, `every script a workflow names, and every workflow with a step that fails by itself, is a check with its test or is said to fail no pull request${unlisted.size ? `: not so for ${[...unlisted].join(", ")}. Mend: add it to CHECKS in tests/mend-test.mjs with the test that reads its failures, or to NOT_CHECKS with why it fails no pull request` : ""}`);
for (const [name, why] of Object.entries(NOT_CHECKS)) ok(fs.existsSync(path.join(root, name)) && why, `${name} is there, and says why it is no check`);

// the inventory of the core's parts (INVENTORY.md; #534, point 4), read whole, each folder of inventory/ it names put
// in place by scripts/inventory.mjs (#750, point 1), a sweep whose source is the tracked files
// (tasks/cleaning.md, "A sweep's scope is read, not listed"; #593, point 2): each tracked file is claimed by a part's
// line, or lies under a path its section "What the inventory leaves out" names with the reason. A part's line is a
// bullet from the first "##" heading to that section, its lines joined (what stands above, the trials, and below, the
// challenge and the verdicts, claims nothing); the paths it names are the backticked ones before its first ": ", a
// folder (ending in /) naming what lies under it, and a script's line claims its test too, tests/<its name>-test.mjs.
// The inventory says on a line that opens "Challenged" the day a fresh session challenged it (#593, point 3).
const LEAVES = "What the inventory leaves out";
// the one reader of INVENTORY.md's lines: each block (a line and the indented lines wrapped under it) joined into one,
// in time linear in its length (a split on the line breaks and a trim of each piece, the first only at its end, never a pattern around a break)
const inventoryBlocks = text => String(text).split(/\r?\n(?! )/u).map(b => b.split("\n").map((s, i) => i ? s.trim() : s.trimEnd()).join(" "));
function inventoryOf(text) {
  const parts = new Set(), leaves = new Map();
  let phase = "above";
  for (const block of inventoryBlocks(text)) {
    const heading = /^(#{1,6})\s+(.*)$/u.exec(block);
    if (heading) {
      if (heading[1] === "##") phase = heading[2].trim() === LEAVES ? "leaves" : phase === "above" ? "parts" : phase === "parts" ? "parts" : "below";
      continue;
    }
    if (!/^- /u.test(block) || phase === "above" || phase === "below") continue;
    const [names, ...rest] = block.split(": ");
    for (const m of names.matchAll(/`([^`]+)`/gu)) {
      if (phase === "leaves") leaves.set(m[1], rest.join(": ").trim());
      else parts.add(m[1]);
    }
  }
  return { parts, leaves };
}
const under = (file, names) => [...names].some(n => n === file || (n.endsWith("/") && file.startsWith(n)));
function unclaimed(files, { parts, leaves }) {
  return files.filter(f => {
    const test = /^tests\/(.+)-test\.mjs$/u.exec(f);
    return !under(f, parts) && !under(f, leaves.keys()) && !(test && (parts.has(`scripts/${test[1]}.mjs`) || parts.has(`scripts/${test[1]}.sh`)));
  });
}
{
  const one = inventoryOf("# I\n\n- *A trial:* `scripts/t.mjs`: ran.\n\n## Checks\n\n- `scripts/a.mjs`, `setup/t/`: does a.\n### More\n\n- `scripts/b.mjs`: does\n  b: more.\n\n## What the inventory leaves out\n\n- `words/`: the owner's words.\n- `x.md`:\n\n## The challenge\n\n- `scripts/c.mjs`: weighed.\n");
  ok(one.parts.has("scripts/a.mjs") && one.parts.has("setup/t/") && one.parts.has("scripts/b.mjs") && !one.parts.has("words/")
    && one.leaves.get("words/") === "the owner's words." && one.leaves.get("x.md") === "",
    "the inventory reads a part's paths before its first colon, its lines joined, and the paths left out with their reasons");
  ok(!one.parts.has("scripts/t.mjs") && !one.parts.has("scripts/c.mjs") && !one.leaves.has("scripts/c.mjs"),
    "a bullet above the first heading of parts, or below the section left out, claims nothing");
  const files = ["scripts/a.mjs", "tests/a-test.mjs", "setup/t/k.tmpl", "words/1.md", "scripts/c.mjs", "tests/c-test.mjs", "x.md"];
  ok(unclaimed(files, one).join() === "scripts/c.mjs,tests/c-test.mjs", "a file no line claims and no path leaves out is unclaimed, a test with its script");
}
const tracked = (() => {
  try { return execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean); } catch { return null; }
})();
ok(tracked !== null && tracked.length > 0, `the tracked files are read${tracked ? "" : ". Mend: run the test in a clone of the repository, where git lists its files"}`);
{
  const at = scratchDir("inventory-");
  fs.writeFileSync(path.join(at, "INVENTORY.md"), "# I\r\n\r\n## A\r\n\r\nIts parts stand in `inventory/a/`, a file each, read in the order of their names.\r\n\r\n## B\n\nIts parts stand in `inventory/b/`, a file each, read in the order of their names.\n\nEnd.\n");
  fs.mkdirSync(path.join(at, "inventory/a"), { recursive: true });
  fs.writeFileSync(path.join(at, "inventory/a/020-y.md"), "- `y`: two\n  lines.\n");
  fs.writeFileSync(path.join(at, "inventory/a/010-x.md"), "- `x`: one.\r\n");
  fs.writeFileSync(path.join(at, "inventory/a/030-z.txt"), "- `z`: not a part.\n");
  ok(whole(at) === "# I\r\n\r\n## A\r\n\r\n- `x`: one.\n- `y`: two\n  lines.\n\r\n## B\n\n\n\nEnd.\n" && folders(at).join() === "inventory/a,inventory/b"
    && partsIn(at, "inventory/b").length === 0, "the inventory is read whole, each folder's parts in the order of their names in place of the line naming it, a file not of Markdown or a folder not there giving none");
  fs.rmSync(at, { recursive: true, force: true });
}
// a part's line written in INVENTORY.md itself: a bullet from its first "##" heading to the section of what it leaves
// out, where only the lines naming the folders stand (#750, point 1), each named with its heading
const inPlace = text => {
  const found = [];
  let phase = "above", heading = "";
  for (const line of String(text).split(/\r?\n/u)) {
    const h = /^(#{1,6})\s+(.*)$/u.exec(line);
    if (h) {
      if (h[1] === "##") phase = h[2].trim() === LEAVES ? "leaves" : phase === "above" || phase === "parts" ? "parts" : "below";
      heading = line;
    } else if (phase === "parts" && /^- /u.test(line)) found.push(`${heading}: ${line.slice(0, 60)}`);
  }
  return found;
};
ok(inPlace("# I\n\n- `t`: above.\n\n## A\n\nIts parts stand in `inventory/a/`, a file each, read in the order of their names.\n### Sub\n\n- `x`: here.\n\n## B\r\n\r\n- **y**: no folder.\r\n\n## What the inventory leaves out\n\n- `w/`: left out.\n\n## The challenge\n\n- `c`: below.\n").join("; ") === "### Sub: - `x`: here.; ## B: - **y**: no folder.",
  "a part's line in INVENTORY.md itself is found under any heading of parts, one above them, left out or below is not");
const written = inPlace(fs.readFileSync(path.join(root, "INVENTORY.md"), "utf8"));
ok(written.length === 0, `no part's line stands in INVENTORY.md itself${written.length ? `: not so for ${written.join("; ")}. Mend: move each such line, byte for byte, into a file of its own in the folder its heading names (a heading with none gets the line "Its parts stand in \`inventory/<folder>/\`, a file each, read in the order of their names."), named to stand in order between its neighbours (NNN-<name>.md)` : ""}`);
const inventoryText = whole(root);
// each folder of inventory/ named in INVENTORY.md, each named folder there with its parts, each a file of Markdown
const entries = at => { try { return fs.readdirSync(path.join(root, at), { withFileTypes: true }); } catch { return null; } };
const named = folders(root);
const stray = [...(entries("inventory") ?? []).filter(d => !named.includes(`inventory/${d.name}`)).map(d => `inventory/${d.name}, named nowhere`),
  ...named.filter(f => !entries(f)?.length).map(f => `${f}, named but not there or empty`),
  ...named.flatMap(f => (entries(f) ?? []).filter(e => !e.isFile() || !e.name.endsWith(".md")).map(e => `${f}/${e.name}, no file of Markdown`))];
ok(stray.length === 0, `each folder of inventory/ is named in INVENTORY.md, and holds its parts, each a file of Markdown directly in it${stray.length ? `: not so for ${stray.join("; ")}. Mend: name each folder under its heading in INVENTORY.md with the line "Its parts stand in \`inventory/<folder>/\`, a file each, read in the order of their names.", or take it out where it holds no part; and make each part a file NNN-<name>.md directly in a folder named there` : ""}`);
const inv = inventoryOf(inventoryText);
// (save the hidden place's files, which stand on a trial's branch alone, each a part of the rule file whose path it
// mirrors, so claimed with it; on main the place stands empty: hidden.mjs)
const left = unclaimed((tracked ?? []).filter(f => !f.startsWith(`${HIDDEN}/`)), inv);
ok(left.length === 0, `each tracked file is claimed by a part of the inventory or left out there with its reason${left.length
  ? `: not so for ${left.length}, ${left.slice(0, 20).join(", ")}${left.length > 20 ? ", ..." : ""}. Mend: name each on the line of the part it belongs to, in its file under inventory/, or add a file for it to the folder INVENTORY.md names under the heading it belongs to, named to stand in order between its neighbours (NNN-<name>.md), its line as "How a line reads" says (what it does, where it must run, what else does it, searched on the web too, and a verdict); or, where it is no part (a rule file's content, a record), name it or its folder under "${LEAVES}" with the reason`
  : ""}`);
const bare = [...inv.leaves].filter(([, why]) => !why).map(([name]) => name);
ok(bare.length === 0, `each path INVENTORY.md leaves out says why${bare.length ? `: not so for ${bare.join(", ")}. Mend: after its ": ", say why it is no part of the core` : ""}`);
const gone = [...inv.parts, ...inv.leaves.keys()].filter(name => !/\s/u.test(name) && (name.includes("/") || /^\.?[\w-]+\.[\w.]+$|^[A-Z]+$/u.test(name)))
  .filter(name => name.split("/").includes("..") || !fs.existsSync(path.join(root, name))).sort();
ok(/^Challenged\b.*\b\d{4}-\d{2}-\d{2}\b/mu.test(inventoryText), `INVENTORY.md says on a line that opens "Challenged" the day a fresh session challenged it${/^Challenged\b.*\b\d{4}-\d{2}-\d{2}\b/mu.test(inventoryText) ? "" : ". Mend: have a fresh session that wrote no part of it read it whole for what it lacks, write its finds in, and add the line \"Challenged whole: <the day>\" (tasks/cleaning.md, \"An inventory or an audit is challenged once for what it missed\")"}`);
ok(gone.length === 0, `each file a line of the inventory names is there${gone.length
  ? `: not so for ${gone.join(", ")}. Mend: in the part's file under inventory/ (or in INVENTORY.md, for a path it leaves out), name the file where it went, or take out the file of a part that is gone`
  : ""}`);
// a part's line that records a trial of a maintained tool (*Tried:*) says which of the part's bugs the tool reads
// (*Replayed:*; tasks/moves.md, "A trial of a maintained tool replays the part's past bugs"; #593)
const unreplayed = text => inventoryBlocks(text).filter(l => /^- /u.test(l))
  .filter(l => /\*Tried:\*/u.test(l) && !/\*Replayed:\*/u.test(l)).map(l => l.split(": ")[0].replace(/^- /u, ""));
ok(unreplayed("- `a.mjs`: reads.\n  *Tried:* a tool, 2 s.\n- `b.mjs`: reads. *Tried:* a tool. *Replayed:* #1 read.\n- `c.mjs`: reads.").join() === "`a.mjs`",
  "a part's line that records a trial and replays none of its bugs is found, one that replays them or records no trial is not");
ok(inventoryBlocks("- `a`: x\r\n  wrapped \n    more\n- `b`: y").join("|") === "- `a`: x wrapped more|- `b`: y" && inventoryBlocks("- a" + " ".repeat(400000) + "b").length === 1,
  "the one reader joins a line's wrapped parts with one space each, and reads a long run of spaces as one line");
const notReplayed = unreplayed(inventoryText);
ok(notReplayed.length === 0, `each part of the inventory that records a trial says which of the part's bugs the tool reads and which it does not${notReplayed.length
  ? `: not so for ${notReplayed.join(", ")}. Mend: for each bug filed against the part, run the tool on the test cases its merged fix added or changed, taken from those on the default branch and never from the issue's text, and add to its line "*Replayed:*" with each bug's number and whether the tool reads its case or not ("none" where no bug was filed; a bug whose fix added or changed no test case named as not run), as tasks/choices.md says ("A trial of a maintained tool replays the part's past bugs")`
  : ""}`);

// Every mend a script of the core gives that names the installer by its path gives it guarded, so that a step written
// ahead of a sync passes on a copy that holds no installer yet ("The core's checks run in a project's own jobs as they
// stand" in AGENTS.md; #1093): each `node <path>install.mjs` on a line that says "Mend" stands after `then `, after PowerShell's
// `if (Test-Path <path>) { ` (#2265, point 4), or after "in the core, " where the mend gives the core's own repository
// its form too, the installer always there.
const unguarded = (line, any = false) => (any || /Mend/u.test(line)) && [...line.matchAll(/node\s+\S*install\.mjs/gu)].some(m => !/(?:then |if \(Test-Path \S+\) \{ |in the core, )$/u.test(line.slice(0, m.index)));
ok(unguarded("FAIL x. Mend: run node core/scripts/install.mjs, then the check") && !unguarded("FAIL x. Mend: run `if [ -f core/scripts/install.mjs ]; then node core/scripts/install.mjs all; fi`") && !unguarded("FAIL x. Mend: run `if [ -f core/scripts/install.mjs ]; then node core/scripts/install.mjs; fi` (in the core, node scripts/install.mjs)") && !unguarded("node core/scripts/install.mjs # no mend here")
  && !unguarded("FAIL x. Mend: run `if [ -f core/scripts/install.mjs ]; then node core/scripts/install.mjs; fi` (in PowerShell, `if (Test-Path core/scripts/install.mjs) { node core/scripts/install.mjs }`)") && unguarded("FAIL x. Mend: run `if [ -f a ]; then :; fi` (in PowerShell, `{ node core/scripts/install.mjs }`)"),
  "an install mend with the installer unguarded is found; a guarded one, in bash or in PowerShell, the core's own form beside it, and a line that gives no mend, are not");
ok(unguarded("const mend = `run \\`node core/scripts/install.mjs types\\``", true) && !unguarded("const mend = `run \\`node core/scripts/install.mjs types\\``") && !unguarded("a `if [ -f core/scripts/install.mjs ]; then node core/scripts/install.mjs types; fi` b", true),
  "in a step, every line that names the installer is read as a mend, whether or not it says \"Mend\"");
const openInstalls = (tracked ?? []).filter(f => /^scripts\/.*\.(?:mjs|sh)$/u.test(f))
  .flatMap(f => fs.readFileSync(path.join(root, f), "utf8").split("\n").flatMap((l, i) => (unguarded(l, /^scripts\/(?:steps\/|step-writers\.mjs$)/u.test(f)) ? [`${f}:${i + 1}`] : [])));
ok(openInstalls.length === 0, `every mend of the core's scripts that names the installer gives it guarded${openInstalls.length ? `: not so at ${openInstalls.join(", ")}. Mend: write it as \`if [ -f <the path> ]; then node <the path>; fi\` (in PowerShell, \`if (Test-Path <the path>) { node <the path> }\`), as installStep() of scripts/packages.mjs builds it` : ""}`);

for (const [check, test] of Object.entries(CHECKS)) {
  let text = "";
  try { text = fs.readFileSync(path.join(root, test), "utf8"); } catch { /* read as missing below */ }
  const reads = /from "\.\.\/scripts\/mend\.mjs"/u.test(text) && /\bmended\(/u.test(text);
  ok(fs.existsSync(path.join(root, check)) && reads, `${check}: its test, ${test}, reads its failures for their mend${reads ? ""
    : `${text ? "" : " (no such test)"}. Mend: in ${test}, run the check where it fails and ask mended() of scripts/mend.mjs of its output`}`);
}

// each check of Node's whose entry runs through guard() (#1140, point 1): its import from mend.mjs and its call
for (const check of Object.keys(CHECKS).filter(c => c.endsWith(".mjs"))) {
  let text = "";
  try { text = fs.readFileSync(path.join(root, check), "utf8"); } catch { /* read as missing below */ }
  // (or, in a script that stands alone, as the start hook runs reading.mjs from stdin, mend.mjs imported late)
  const through = (/^import \{[^}]*\bguard\b[^}]*\} from "\.\/mend\.mjs";$/mu.test(text) || /\(await import\("\.\/mend\.mjs"\)\)\.guard\(import\.meta\.url\)/u.test(text))
    && /\bguard\(import\.meta\.url\)/u.test(text);
  ok(through, `${check}: its entry runs through guard(), so an error it does not catch fails with its mend${through ? ""
    : `. Mend: start the script through \`guard()\` from \`scripts/mend.mjs\`: import { guard } from "./mend.mjs", and write its entry as if (guard(import.meta.url)) { ... } in place of started(), or call guard(import.meta.url) before its first statement`}`);
}
// each hostile test runs the core's scripts through check-runs.mjs, which reads each run that fails (#1140, point 2)
const hostile = fs.readdirSync(path.join(root, "tests")).filter(f => /^hostile-.+-test\.mjs$/u.test(f));
ok(hostile.length > 0, `the hostile tests are found${hostile.length ? "" : ". Mend: run the test from the core's clone, where tests/hostile-*-test.mjs stand"}`);
for (const f of hostile) {
  const text = fs.readFileSync(path.join(root, "tests", f), "utf8");
  const watched = !/["'`](?:node:)?child_process["'`]/u.test(text);
  ok(watched, `tests/${f} runs what it starts through scripts/check-runs.mjs${watched ? ""
    : `. Mend: in tests/${f}, import spawnSync and execFileSync from "../scripts/check-runs.mjs" in place of "node:child_process"`}`);
}
const answerFaults = [...ANSWERS].filter(a => a in CHECKS || !fs.existsSync(path.join(root, a)));
ok(answerFaults.length === 0, `each proof whose exit code is its answer is there and no check${answerFaults.length ? `: not so for ${answerFaults.join(", ")}. Mend: take it out of ANSWERS in scripts/check-runs-read.mjs` : ""}`);

{ // a script in a folder named with two dots is under the folder it runs in
  const here = scriptNamed(pathToFileURL(path.join(process.cwd(), "..x", "s.mjs")));
  ok(here === "..x/s.mjs", "a script in a folder whose name starts with two dots is named from where it runs", here);
}

console.log(`${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;
