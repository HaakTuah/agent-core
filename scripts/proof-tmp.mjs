// Temporary: whether textsOf reads whole in the host's run. Prints counts alone.
import { textsOf } from "./owner-yes.mjs";
for (const n of [1725, 549]) { const g = textsOf(process.env.GITHUB_REPOSITORY, [n]); console.log(`proof of issue ${n}: read ${g.read}, texts counted ${g.texts.length}`); }
