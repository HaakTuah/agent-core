// The step of setup/sync-notes/490-what-a-game-is-for.md, which steps.mjs, beside this folder, loads with the rest in the order
// of their names.
import { COST } from "../step-checks.mjs";

export default {
  lead: "16 November 2026, what a game is for",
  cost: COST.read,
  unread:
    'whether a project is a game, and whether its *game page* says what the game is for, is a reading of what it builds; the page is written in the game\'s next pull request that adds a feature (`core/tasks/game-design.md`, "Every game says what it is for, on one page"), not at the sync, and the design check reads the feature against it there',
};
