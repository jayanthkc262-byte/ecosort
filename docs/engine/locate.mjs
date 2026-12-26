// Each grid cell predicts a centre logit, two offsets, and log width/height.
// All returned coordinates are fractions of the uncropped source image.
export function overlap(a, b) {
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (w * h) / Math.max(1e-8, a.w * a.h + b.w * b.h - w * h);
}
export function decode(grid, threshold) {
  if (grid.length !== 2000 || !(threshold > 0 && threshold < 1))
    throw Error("Invalid locator output");
  const candidates = [];
  for (let i = 0; i < 400; i++) {
    const score = 1 / (1 + Math.exp(-grid[i]));
    if (!(score >= threshold)) continue;
    const cx = ((i % 20) + 0.5 + grid[400 + i]) / 20,
      cy = (Math.floor(i / 20) + 0.5 + grid[800 + i]) / 20;
    const hw = 0.15 * Math.exp(Math.min(2, grid[1200 + i])),
      hh = 0.15 * Math.exp(Math.min(2, grid[1600 + i]));
    const x = Math.max(0, cx - hw),
      y = Math.max(0, cy - hh);
    const w = Math.min(1, cx + hw) - x,
      h = Math.min(1, cy + hh) - y;
    if (w >= 0.035 && h >= 0.035) candidates.push({ x, y, w, h, score });
  }
  const kept = [];
  for (const c of candidates.sort((a, b) => b.score - a.score)) {
    if (kept.every((b) => overlap(b, c) <= 0.4)) kept.push(c);
    if (kept.length === 8) break;
  }
  return kept;
}
export function toInput(bytes) {
  if (bytes.length !== 409600)
    throw Error("Expected an RGBA image at 320 × 320");
  const z = new Float32Array(307200);
  for (let i = 0; i < 102400; i++) {
    z[i] = bytes[4 * i] / 127.5 - 1;
    z[i + 102400] = bytes[4 * i + 1] / 127.5 - 1;
    z[i + 204800] = bytes[4 * i + 2] / 127.5 - 1;
  }
  return z;
}
