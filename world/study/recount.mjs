// Run from any directory with Node. No game install, account or network required.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { game, measure } from "./measure.mjs";

function number(value, min = -Infinity, max = Infinity) {
  assert(Number.isFinite(value) && value >= min && value <= max, "Value outside the measurement range");
  return value;
}

function tick(value, min = 0) {
  assert(Number.isSafeInteger(value) && value >= min, "Expected an integer counter");
  return value;
}

function rows(value, min = 1, max = 10000) {
  assert(Array.isArray(value) && value.length >= min && value.length <= max, "Unexpected sample count");
  return value;
}

const helpers = { number, tick, rows, assert, round: (x, digits = 2) => Number(number(x).toFixed(digits)) };
const sample = JSON.parse(readFileSync(new URL("./sample.json", import.meta.url), "utf8"));
assert.equal(sample.game, game, "Sample belongs to a different game");
const reference = measure(sample.observations, helpers);
assert.deepStrictEqual(reference, sample.expected, "Recount disagrees with the published sample");

const args = process.argv.slice(2);
assert(args.length <= 1, "Usage: node recount.mjs [my-observations.json]");
const report = { game, study: sample.study, revision: sample.revision, reference, limits: sample.limits };
if (args.length) {
  // Copy sample.json, replace observations, leave the packaged reference intact.
  const own = JSON.parse(readFileSync(args[0], "utf8"));
  assert.equal(own.game, game, "Comparison belongs to a different game");
  report.comparison = measure(own.observations, helpers);
}
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
