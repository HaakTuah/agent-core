// #2371. A project customises its bug template and loses one heading.
import { read, write } from "../stage-helpers.mjs";

const bug = ".github/ISSUE_TEMPLATE/bug_report.md";
export default {
  stage: dir => write(dir, bug, read(dir, bug).replace("**What happened**", "**Our observations**")),
  mend: dir => write(dir, bug, read(dir, bug).replace("**Our observations**", "**What happened**")),
};
