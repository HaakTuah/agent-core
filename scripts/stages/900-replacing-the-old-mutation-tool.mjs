// #815. Steps 420 and 810 remove the command or replace it with none. Keep those
// rows where staged together. Otherwise stage a project already running strength.
import { ROW } from "./810-the-mutation-tool-named-from-the-core-s-list.mjs";
import { LIST } from "../mutation-tools.mjs";
import { read, write } from "../stage-helpers.mjs";
import strong from "../steps/420-how-strong-the-tests-are.mjs";
import named from "../steps/810-the-mutation-tool-named-from-the-core-s-list.mjs";
import { toolOf } from "../strength.mjs";

const file = "core-manifest.md";
const old = "node core/scripts/mutate.mjs --report {report} {lines}";

export default {
  hiddenBy: [strong.lead, named.lead],
  stage(dir) {
    const text = read(dir, file), tool = toolOf(text);
    if (!tool || tool.none === "" || tool.none === LIST.tools.mutmut.none) return;
    write(dir, file, text.replace(ROW, `| *mutation tool* | \`${old}\` |`));
    write(dir, ".github/workflows/strength-staged.yml", "name: strength\non:\n  pull_request:\njobs:\n  tests:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node core/scripts/install.mjs all\n      - run: STRENGTH_BASE=origin/main node core/scripts/strength.mjs\n");
  },
  // The project chooses a tool of its own.
  mend: dir => write(dir, file, read(dir, file).replace(old, "node local.mjs --report {report} {lines}")),
};
