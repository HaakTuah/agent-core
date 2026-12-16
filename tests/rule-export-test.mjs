// Exercise rule delivery from the core and the actual git archive a project receives (#2769).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { untar } from "../scripts/releases.mjs";
import { scratch, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { core, env, fresh, pin, run } = scratch("rule-export-");
const project = fresh("project"), copy = path.join(project, "core");
fs.mkdirSync(copy);
untar(copy, execFileSync("git", ["archive", pin], { cwd: core, env, maxBuffer: 1 << 26 }));
fs.writeFileSync(path.join(project, "core-manifest.md"), `# Core manifest\n\nCore: ${CORE} at ${pin}, copied whole under core/ (never edited here).\n\n## Names\n- A task: an entry of \`docs/Q.md\`.\n\n## Slots\n| Slot | Here |\n| --- | --- |\n| *progress file* | \`docs/Q.md\` |\n`);
const lookup = rule => run(project, "core/scripts/rule.mjs", `core/${rule}`);
const typesRule = "tasks/test-runs.md: Types are checked where the language has a checker";
const reviewRule = "roles/shared/review-guidelines.md: A rule file changed";

ok(!fs.existsSync(path.join(copy, "core-changes")), "the test uses the export which omits the core's own rules");
const types = lookup(typesRule);
ok(types.status === 0 && types.out.includes("it says the check did not run and passes; in the core, it fails") &&
  types.out.includes('References in the core repository\n- "Nothing locks a project", the core\'s `core-changes/projects.md`') &&
  !types.out.includes("\n**Nothing locks a project"),
  "the project gets the advisory type-check exception and the origin of the cited authoring rule", types.out);
const review = lookup(reviewRule);
ok(review.status === 0 && review.out.includes('`core-changes/rules.md`, "A rule is written to one pattern"') &&
  !review.out.includes("`core/core-changes/") && !review.out.includes("\n**A rule is written to one pattern"),
  "a running reference to the core's review pattern uses its source path and keeps the blocking review criterion", review.out);
const coreTypes = run(core, "scripts/rule.mjs", typesRule), coreReview = run(core, "scripts/rule.mjs", reviewRule);
ok(coreTypes.status === 0 && coreTypes.out.includes('It names `core-changes/projects.md`, "Nothing locks a project":') &&
  coreReview.status === 0 && coreReview.out.includes('It names `core-changes/rules.md`, "A rule is written to one pattern":'),
  "the core still expands both named rules in full", coreTypes.out);
const queue = lookup("roles/shared/inbox.md: The progress file holds order only");
ok(queue.status === 0 && queue.out.startsWith("**The progress file (`docs/Q.md`) holds order only**") &&
  queue.out.includes('It names `core/roles/shared/inbox.md`, "Bugs don\'t wait":\n**Bugs don\'t wait**') &&
  queue.out.includes("In this project, a task: an entry of `docs/Q.md`."),
  "an exported named rule still expands with the project's slots and names", queue.out);

const checked = run(project, "core/scripts/rule.mjs", "--check", "core/scripts/types.mjs");
ok(checked.status === 0 && checked.out.includes(types.out.trim()), "check lookup supplies the same project-facing rule", checked.out);
done("exported rules");
