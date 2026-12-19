// #1415: only a base given to the strength command should clear the sync report's advice.
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { strengthNamed } from "../scripts/step-checks-tests.mjs";
import { inMemory } from "../scripts/steps-kit.mjs";

const { ok, done } = tally();
const manifest = "| *mutation tool* | `node mutate.mjs --report {report} {lines}` |";
const check = "node core/scripts/strength.mjs", base = "STRENGTH_BASE=origin/main";

function expect(run, given, plain = false) {
  const value = plain ? run : `|\n          ${run.replaceAll("\n", "\n          ")}`;
  const workflow = parseYaml(`on: pull_request
jobs:
  tests:
    steps:
      - run: ${value}
`);
  const advice = strengthNamed(inMemory({ "tests.yml": workflow }, {}, manifest));
  ok(given ? advice === null : advice?.includes("STRENGTH_BASE"), `${given ? "accept" : "ask for a base in"} ${JSON.stringify(run)}`, advice);
}

// A plain YAML scalar loses a trailing comment before the script reader sees it. Use a block for shell comments.
expect(`${base} ${check}`, true, true);
expect(`${check} # STRENGTH_BASE=x`, false);
expect(`${check}; # STRENGTH_BASE=x`, false);
expect(`${check} # STRENGTH_BASE=x\n${check}`, false);
expect(`STRENGTH_BASE=x true; ${check}`, false);
expect(`echo STRENGTH_BASE=x; ${check}`, false);
expect(`STRENGTH_BASE=""origin/main ${check}`, true);
expect(`export STRENGTH_BASE=''origin/main # given\n${check} # measured`, true);
expect(`${base} # before the run\ntrue\n${check}`, true);
expect(`true && OTHER=1 ${base} ${check} || echo failed`, true);
expect(`STRENGTH_BASE=origin/\${{ github.base_ref }} ${check}`, true);
expect(`STRENGTH_BASE="topic#1" ${check}`, true);
expect(`STRENGTH_BASE='topic #1' ${check}`, true);
expect(`env ${base} OTHER=1 ${check}`, true);
expect(`echo '#'; ${base} ${check}`, true);
expect(`${check}\nexport ${base}`, false);
expect(`${base}; ${check}`, false);
expect(`export ${base}; ${check}`, false);
expect(`${base} true\n${check}`, false);
expect(`echo export ${base}\n${check}`, false);
expect(`echo ${base} ${check}`, false);
expect(`echo token # ignored\u2028; ${base} ${check}`, false);
expect(`STRENGTH"?"BASE=x ${check}`, false);
expect(`${base} ${check} --whole`, false);
expect(`echo "; ${base} ${check};"\n${check}`, false);
expect(`# ${base} ${check}\n${check}`, false);
expect(`${base}\ntrue # ${check}`, false);
expect(`${base} node other/scripts/strength.mjs\n${check}`, false);
expect(`export STRENGTH_BASE=''\n${check}`, false);
expect(`${base}\nSTRENGTH_BASE=\n${check}`, false);
expect(`export ${base}\nSTRENGTH_BASE='' ${check}`, false);
expect(`${check}\n${base} ${check}`, true);
expect(`STRENGTH_BASE=""'' ${check}`, false);
expect(`STRENGTH_BASE= ${check}`, false);
expect(`export ${base} PATH\n${check}`, true);
expect(`export PATH ${base} # also export the base\n${check}`, true);
expect(`export PATH STRENGTH_BASE=''\n${check}`, false);
expect(`export ${base} PATH; ${check}`, false);
expect(`echo 'first\nSTRENGTH_BASE=x\nlast'\n${check}`, false);
expect(`echo "first\nexport ${base}\nlast"\n${check}`, false);
expect(`echo 'first\n${base} ${check}\nlast'`, false);
expect(`cat <<END\n${base}\nEND\n${check}`, false);
expect(`echo '# comment' # unmatched '\n${base} ${check}`, true);
expect(`'${base}' ${check}`, false);
done("the strength step's inline base");
