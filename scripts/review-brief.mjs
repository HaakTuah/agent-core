// #2130. Supply the answer's opening in a direct review brief (tasks/reviews.md, point 7).
// Only the assignment is known. The reviewer supplies every judgment and the evidence.
import { alias } from "./review-assessment.mjs";
import { KINDS } from "./review-marks.mjs";
import { SHA } from "./review-stands.mjs";
import { own } from "./own-mend.mjs";
import { started } from "./started.mjs";

function attribution(details) {
  const [base, reader, ...writers] = details;
  const sessions = [reader, ...writers];
  if (!SHA.test(base) || !writers.length || !sessions.every(name => alias.test(name))
      || new Set(sessions).size !== sessions.length) return null;
  return `Base: ${base}\nReader: ${reader}\nWriters: ${writers.join(" ")}\n`;
}

export function reviewOpening(args) {
  if (!Array.isArray(args)) return null;
  for (const arg of args) if (typeof arg !== "string") return null;
  const [mode, head, stance, ...details] = args;
  const kind = mode === "combined" ? "code" : mode;
  if (!Object.hasOwn(KINDS, kind) || !SHA.test(head)) return null;
  const first = `${KINDS[kind]}: ${head}\n`;
  if (kind !== "code") return args.length === 2 ? first : null;
  if (!["regular", "adversarial"].includes(stance)) return null;
  if (mode === "code" && details.length) return null;
  const who = mode === "combined" ? attribution(details) : "";
  return who === null ? null : first + who + `Stance: ${stance}.\n`;
}

if (started(import.meta.url)) {
  const text = reviewOpening(process.argv.slice(2));
  if (text === null) {
    console.error(own`FAIL: invalid review assignment. Mend: in the core folder run node scripts/review-brief.mjs with combined HEAD STANCE BASE READER WRITER..., code HEAD STANCE, security HEAD or design HEAD. Use full lowercase SHAs, regular or adversarial and distinct session aliases (tasks/reviews.md, point 7).`);
    process.exitCode = 1;
  } else process.stdout.write(text);
}
