// The stage of scripts/steps/831-a-bug-s-test-fails-on-its-base.mjs: how a project that missed that step holds it, and its mend as the step words it.
// scripts/steps-stage.mjs loads it, in the order of the names.
import fs from "node:fs";
import {
  at,
  mutationReasonTold,
  typesHeld,
  write,
  BUG_FILE,
  BUG_WORKFLOW,
  READY_DONE,
} from "../stage-helpers.mjs";
import shapeStep from "../steps/370-how-code-is-put-together.mjs";

const FILE = ".github/workflows/bugs-staged.yml",
  TEST = "test/staged.test.mjs";
const SELECT =
  "      - run: node core/scripts/select.mjs --env RUN\n        env:\n          SELECT_BASE: HEAD^1\n";

export default {
  // (the step whose stage takes out the shape check's config, with which the check reads nothing: taken out beside this
  // one, this one is not asked)
  hiddenBy: [shapeStep.lead],
  // (and the writer of that config, which then asks this one)
  written: [shapeStep.lead],
  // (a job of the project's own that starts a suite through the shape check, as the tests at the pace of a release read
  // done, a test file node runs by itself, which the check would run, and no workflow that runs a bug's test on its base;
  // the kit's mutation row told a reason other than "no tests yet", as step 440's stage does, so that the test leaves
  // step 810 as it was; and the workflow that step 680's stage writes beside its own job, which runs a bug's test on
  // its base and would read this step done where both are taken out at once, gone, as the stages run in the order of
  // their names, this one after 680's; and, so that the test file, tracked once a sync's commit holds it, leaves step 440
  // as it was, its job selects the tests a change can reach, unless step 440's stage, before this one, wrote that file
  // to be asked)
  stage: (dir) => {
    const asked = fs.existsSync(at(dir, TEST));
    write(
      dir,
      FILE,
      asked
        ? READY_DONE
        : READY_DONE.replace(
            "      - run: node core/scripts/shape.mjs",
            `${SELECT}      - run: node core/scripts/shape.mjs`,
          ),
    );
    write(dir, TEST, "export {};\n");
    fs.rmSync(at(dir, BUG_FILE), { force: true });
    mutationReasonTold(dir);
    typesHeld(dir);
  },
  // (the mutation row stays as the stage wrote it, which no step reads as undone)
  after: (dir) => {
    for (const f of [FILE, BUG_FILE, TEST]) fs.rmSync(at(dir, f), { force: true });
  },
  mend: (dir) => write(dir, BUG_FILE, BUG_WORKFLOW),
};
