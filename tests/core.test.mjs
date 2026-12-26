import { test } from "node:test";
import assert from "node:assert/strict";
import {
  duplicate,
  category,
  toCSV,
  stats,
  reply,
  distribution,
  sorted,
  materials,
} from "../src/core.mjs";
import { validateHeader, quality } from "../docs/engine/classifier.mjs";
import { readFileSync } from "node:fs";
const row = {
  label: "metal",
  confirmed: "paper",
  score: 0.51,
  decision: "reviewed",
  created: "2026-12-17T10:00:00Z",
};
test("review keeps model output", () => {
  assert.equal(category(row), "paper");
  assert.equal(row.label, "metal");
});
test("correction count", () => assert.equal(stats([row]).corrected, 1));
test("accepted and pending counts", () =>
  assert.equal(stats([row, { ...row, decision: "pending" }]).pending, 1));
test("empty dashboard", () => assert.equal(stats([]).score, null));
test("day grouping", () =>
  assert.equal(distribution([row], false, new Date(row.created)).at(-1).n, 1));
test("month grouping", () =>
  assert.equal(distribution([row], true, new Date(row.created)).at(-1).n, 1));
test("CSV preserves both labels", () =>
  assert.match(toCSV([row]), /"metal".*"paper"/));
test("camera repeats", () => {
  assert.ok(duplicate([11, 33], [12, 35]));
  assert.ok(!duplicate([0, 0], [100, 0]));
});
test("assistant flags batteries", () =>
  assert.match(reply("dispose of battery"), /specialist/));
test("assistant supports every manual category", () =>
  materials.forEach((label) =>
    assert.ok(reply("dispose", { label }).length > 35),
  ));
test("sorted rankings", () =>
  assert.equal(sorted({ glass: 0.2, plastic: 0.8 })[0][0], "plastic"));
test("reject corruption before decode", () =>
  assert.throws(() => validateHeader(new ArrayBuffer(80))));
test("check JPEG and WebP", () => {
  for (const k of ["glass.jpg", "studio.webp"])
    validateHeader(Uint8Array.from(readFileSync("docs/images/" + k)).buffer);
});
test("low detail", () =>
  assert.equal(quality(new Float32Array(3 * 224 * 224)), "detail"));
