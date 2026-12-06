// What the cases of the holders script's tests (tests/holders-*-test.mjs) share: the rule file they read, the list of
// entries written for a scratch project, and the scratch project itself, made in a folder the test removes when it
// ends. Kept in scripts/, since tests/ holds the core's tests alone (#614; split from one file by the part of
// holders.mjs each case tests, #852). Node's own modules and the holders script only.
import fs from "node:fs";
import path from "node:path";
import { entryFile } from "./holders.mjs";

export const text = [
  "# A module",
  "",
  "Read when needed.",
  "",
  "**1. A rule of a paragraph.**",
  "- Its first point.",
  "- **A rule inside it:** said here.",
  "  - and its own point.",
  "",
  "Running text with **bold** inside opens nothing.",
  "",
  "**2. The next one,** said in one line.",
  "",
  "1. **Numbered** and its text",
  "   on two lines.",
  "   - **Its own item,** indented.",
  "2. **The second numbered.**",
  "",
  "```",
  "**Not a rule** in a fence.",
  "```",
  "",
  "- **A last item.**",
].join("\n");

// (the list as its entries stand: a file for each rule, named as entryFile names it)
export const writeList = (
  dir,
  { holders: h = {}, behind: b = {}, numbers: n = {}, moments: m = {} },
) => {
  fs.mkdirSync(path.join(dir, "scripts", "holders"), { recursive: true });
  for (const key of new Set([
    ...Object.keys(h),
    ...Object.keys(b),
    ...Object.keys(n),
    ...Object.keys(m),
  ])) {
    fs.writeFileSync(
      path.join(dir, "scripts", "holders", entryFile(key)),
      JSON.stringify({
        rule: key,
        ...(key in h ? { holder: h[key] } : {}),
        ...(key in b ? { behind: b[key] } : {}),
        ...(key in n ? { number: n[key] } : {}),
        ...(key in m ? { moment: m[key] } : {}),
      }),
    );
  }
};
/** A function that makes a scratch project under `tmp`: the rule file above, an empty check, the list `holdersJson` as
 *  entries (or the text of one broken entry) and the `extra` files given (path to text). */
export const projectIn =
  (tmp) =>
  (holdersJson, extra = {}) => {
    const dir = fs.mkdtempSync(path.join(tmp, "p-"));
    fs.mkdirSync(path.join(dir, "tasks"));
    fs.mkdirSync(path.join(dir, "scripts"));
    fs.writeFileSync(path.join(dir, "tasks", "x.md"), text);
    fs.writeFileSync(path.join(dir, "scripts", "a-check.mjs"), "");
    if (typeof holdersJson === "string") {
      fs.mkdirSync(path.join(dir, "scripts", "holders"));
      fs.writeFileSync(path.join(dir, "scripts", "holders", "broken.json"), holdersJson);
    } else
      writeList(dir, {
        holders: holdersJson,
        behind: extra.behind,
        numbers: extra.numbers,
        moments: extra.moments,
      });
    delete extra.behind;
    delete extra.numbers;
    delete extra.moments;
    for (const [f, t] of Object.entries(extra)) {
      fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
      fs.writeFileSync(path.join(dir, f), t);
    }
    return dir;
  };
