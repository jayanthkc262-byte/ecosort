import test from "node:test";
import assert from "node:assert/strict";
import {
  change,
  sampleQuality,
  cropRect,
  matchTracks,
  sampleDelay,
} from "../src/scanner.mjs";
import { decode, overlap, toInput } from "../docs/engine/locate.mjs";
import { extendedReview } from "../docs/engine/classifier.mjs";
test("RGB normalization and channel order", () => {
  const a = new Uint8Array(409600);
  a.set([255, 0, 127, 255]);
  const r = toInput(a);
  assert.equal(r.length, 307200);
  assert.equal(r[0], 1);
  assert.equal(r[102400], -1);
  assert.ok(Math.abs(r[204800]) < 0.005);
  assert.throws(() => toInput([]));
});
test("detector clips edges, suppresses duplicates and limits boxes", () => {
  const a = new Float32Array(2000);
  a.fill(-12, 0, 400);
  assert.deepEqual(decode(a, 0.42), []);
  a[0] = 7;
  a[210] = 8;
  a[211] = 7;
  const [center, edge] = decode(a, 0.42);
  assert.equal(decode(a, 0.42).length, 2);
  assert.equal(edge.x, 0);
  assert.equal(edge.y, 0);
  assert.equal(overlap(center, edge), 0);
  assert.ok(Math.abs(overlap(center, center) - 1) < 1e-6);
  a.fill(6, 0, 400);
  assert.equal(decode(a, 0.42).length, 8);
  assert.throws(() => decode([], 0));
});
test("exposure, contrast and signature differences", () => {
  const img = new Uint8Array(16 * 16 * 4);
  const q = () => sampleQuality(img, 16);
  assert.match(q().issue, /light/);
  img.fill(255);
  assert.match(q().issue, /glare/);
  img.fill(99);
  const base = q();
  assert.match(base.issue, /refocus/);
  for (let i = 0; i < 256; i += 2) img.fill(200, i * 4, i * 4 + 4);
  assert.equal(q().issue, "");
  assert.equal(change(base.signature, q().signature), 50.5);
  assert.equal(change(null, base.signature), Infinity);
});
test("a tracked result cannot be reused for two targets or a different object", () => {
  let serial = 0;
  const b = { x: 0.1, y: 0.1, w: 0.3, h: 0.3, sig: [14, 14] };
  const next = () => ++serial;
  const a = matchTracks([], [b], next);
  a[0].record = { label: "glass" };
  const c = matchTracks(
    a,
    [
      { ...b, x: 0.11 },
      { ...b, x: 0.2 },
    ],
    next,
  );
  assert.equal(c[0].record.label, "glass");
  assert.equal(c[0].hits, 2);
  assert.equal(c[1].record, undefined);
  const d = matchTracks(a, [{ ...b, sig: [110, 110] }], next);
  assert.notEqual(d[0].id, a[0].id);
});
test("manual crop remains exact and automatic padding stays in the image", () => {
  const b = { x: 0.25, y: 0.25, w: 0.75, h: 0.75 };
  assert.deepEqual(
    cropRect({ ...b, manual: true }, 320, 320),
    [80, 80, 240, 240],
  );
  const [x, y, w, h] = cropRect(b, 320, 320);
  assert.ok(x < 80 && y < 80 && x + w === 320 && y + h === 320);
});
test("automatic sampling backs off on slow devices", () => {
  assert.equal(sampleDelay(10), 110);
  assert.equal(sampleDelay(1000), 450);
  assert.equal(sampleDelay(3000), 950);
});
test("review classifier abstains when no category clears its threshold", () => {
  const w = new Float32Array(3845);
  w[3844] = 0.65;
  const x = new Float32Array(960);
  assert.equal(extendedReview(w, x), "");
  w[3841] = 5;
  assert.equal(extendedReview(w, x), "battery");
  assert.throws(() => extendedReview(w.slice(1), x));
});
import { placeRegion, describeItems } from "../src/scanner.mjs";
test("redrawing a detected item replaces the closest matching box", () => {
  const box = { x: 0.2, y: 0.1, w: 0.2, h: 0.5, id: 1 };
  const next = { ...box, x: 0.22, manual: true, id: 3 };
  const other = { ...box, x: 0.65, id: 2 };
  assert.deepEqual(placeRegion([box, other], next), [next, other]);
  assert.deepEqual(placeRegion([other], next), [other, next]);
  assert.equal(
    describeItems(["Plastic", "Metal", "Plastic"]),
    "3 items scanned · 2 plastic · 1 metal",
  );
});
