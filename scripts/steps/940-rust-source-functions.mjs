import { COST } from "../step-checks.mjs";
import { writeShape } from "../step-writers.mjs";
import { shapeLeft, shapeReadsParsed } from "../step-checks-shape.mjs";

export default { lead: "28 December 2026, Rust source functions", cost: COST.config,
  check: p => shapeReadsParsed(p, "rust-tree"), write: writeShape, left: shapeLeft };
