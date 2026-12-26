import { overlap } from "../docs/engine/locate.mjs";
export function sampleQuality(data, n = 96) {
  let total = 0,
    variance = 0,
    edges = 0;
  const light = new Float32Array(n * n),
    signature = new Uint8Array(16 * 16 * 3);
  for (let i = 0; i < n * n; i++) {
    const lum = (data[i * 4] + 2 * data[4 * i + 1] + data[4 * i + 2]) / 4;
    light[i] = lum;
    total += lum;
    variance += lum * lum;
    if (i >= n) edges += Math.abs(lum - light[i - n]);
    if (i % n) edges += Math.abs(lum - light[i - 1]);
  }
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const i =
        (Math.floor(((y + 0.5) * n) / 16) * n +
          Math.floor(((x + 0.5) * n) / 16)) *
        4;
      for (let j = 0; j < 3; j++) signature[(y * 16 + x) * 3 + j] = data[i + j];
    }
  const exposure = total / (n * n),
    contrast = Math.sqrt(Math.max(0, variance / (n * n) - exposure ** 2)),
    sharpness = edges / (2 * n * (n - 1));
  const issue =
    exposure < 28
      ? "Add more light"
      : exposure > 245
        ? "Reduce glare"
        : contrast < 10 || sharpness < 2.1
          ? "Move closer or refocus"
          : "";
  return { signature, issue, exposure, sharpness };
}
export function change(a, b) {
  if (!a || !b || a.length !== b.length) return Infinity;
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
  return d / a.length;
}
// Ignore small movements and reserve one automatic result per tracked object.
export function matchTracks(prev, boxes, allocate) {
  const matches = boxes.map((b) => ({ ...b }));
  const pairs = [];
  prev.forEach((p, j) =>
    matches.forEach((box, i) => {
      const delta = change(p.sig, box.sig);
      const iou = overlap(p, box);
      if ((iou > 0.27 && delta < 36) || (delta < 13 && iou > 0.05))
        pairs.push({ i, j, weight: iou + Math.max(0, 1 - delta / 36) * 0.45 });
    }),
  );
  const taken = new Set();
  for (const { i, j } of pairs.sort((a, b) => b.weight - a.weight)) {
    if (taken.has(j) || matches[i].id) continue;
    taken.add(j);
    const p = prev[j];
    Object.assign(matches[i], { id: p.id, hits: p.hits + 1, record: p.record });
  }
  for (const q of matches)
    if (!q.id) {
      q.id = allocate();
      q.hits = 1;
    }
  return matches;
}
export function cropRect(box, w, h) {
  const dx = box.manual ? 0 : box.w * 0.055,
    dy = box.manual ? 0 : box.h * 0.055;
  const x = Math.floor(w * Math.max(0, box.x - dx)),
    y = Math.floor(h * Math.max(0, box.y - dy));
  return [
    x,
    y,
    Math.ceil(Math.min(1, box.x + box.w + dx) * w) - x,
    Math.ceil(Math.min(1, box.y + box.h + dy) * h) - y,
  ];
}
export function sampleDelay(ms) {
  return Math.min(950, Math.max(110, Math.round(ms * 0.45)));
}
// A manual correction to an existing target should not add another numbered chip.
export function placeRegion(tracks, box) {
  let best = -1,
    score = 0.54;
  for (const [i, t] of tracks.entries()) {
    const match = overlap(t, box);
    if (match > score) {
      score = match;
      best = i;
    }
  }
  if (best !== -1) return tracks.map((t, i) => (i === best ? box : t));
  const out = [...tracks, box];
  // Keep the current selection visible while bounding overlay growth.
  if (out.length > 9)
    out.splice(
      Math.max(
        0,
        out.findIndex((t) => t.manual && t !== box),
      ),
      1,
    );
  return out;
}
export function describeItems(names) {
  if (names.length < 2) return names[0] || "";
  const tally = new Map();
  for (const label of names) tally.set(label, (tally.get(label) || 0) + 1);
  return (
    names.length +
    " items scanned · " +
    [...tally]
      .map(([label, count]) => count + " " + label.toLowerCase())
      .join(" · ")
  );
}
