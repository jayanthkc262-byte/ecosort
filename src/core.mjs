export const labels = [
  "cardboard",
  "glass",
  "metal",
  "paper",
  "plastic",
  "trash",
];
export const materials = [
  ...labels,
  "food",
  "textile",
  "vegetation",
  "battery",
  "electronics",
  "footwear",
  "unknown",
];
export const samples = [
  "studio",
  "metal15",
  "glass11",
  "cardboard11",
  "paper17",
  "trash05",
];
export const originals = ["bottle", ...labels];
export const sampleLabel = {
  studio: "plastic",
  bottle: "plastic",
  metal15: "metal",
  glass11: "glass",
  cardboard11: "cardboard",
  paper17: "paper",
  trash05: "trash",
};
export const photo = (k) =>
  k === "studio"
    ? "images/studio.webp"
    : samples.includes(k)
      ? "examples/" + k + ".jpg"
      : originals.includes(k)
        ? "images/" + k + ".jpg"
        : "";
export const percent = (x) =>
  x > 0 && x < 0.0005 ? "<0.1%" : (100 * x).toFixed(1) + "%";
export const cap = (k) =>
  k === "food"
    ? "Food waste"
    : k === "pending"
      ? "Needs review"
      : k === "trash"
        ? "General trash"
        : k[0].toUpperCase() + k.slice(1);
export const sorted = (s) =>
  Object.entries(s || {}).sort((a, b) => b[1] - a[1]);
export const category = (r) => r.confirmed || r.label;
export const avg = (r, k) => {
  let v = r.filter((x) => Number.isFinite(x[k]));
  return v.length ? v.reduce((sum, row) => sum + row[k], 0) / v.length : null;
};
export function stats(rows) {
  const counts = Object.fromEntries(materials.map((m) => [m, 0]));
  let accepted = 0,
    pending = 0,
    corrected = 0,
    reviewed = 0;
  for (let r of rows) {
    counts[category(r)]++;
    if (r.decision === "pending") pending++;
    if (r.decision === "accepted") accepted++;
    if (r.decision === "reviewed") reviewed++;
    if (r.confirmed && r.confirmed !== r.label) corrected++;
  }
  return {
    counts,
    accepted,
    pending,
    reviewed,
    corrected,
    total: rows.length,
    score: avg(rows, "score"),
    ms: avg(rows, "inference_ms"),
  };
}
export function distribution(rows, monthly = false, now = new Date()) {
  let periods = [];
  for (let i = monthly ? 5 : 6; i >= 0; i--) {
    let d = new Date(
      now.getFullYear(),
      now.getMonth() - (monthly ? i : 0),
      monthly ? 1 : now.getDate() - i,
    );
    let end = new Date(
      d.getFullYear(),
      d.getMonth() + (monthly ? 1 : 0),
      monthly ? 1 : d.getDate() + 1,
    );
    periods.push({
      label: d.toLocaleDateString(
        "en-IN",
        monthly ? { month: "short" } : { day: "numeric", month: "short" },
      ),
      n: rows.filter(
        (r) => Date.parse(r.created) >= +d && Date.parse(r.created) < +end,
      ).length,
    });
  }
  return periods;
}
export function toCSV(rows) {
  let keys = [
    "created",
    "source",
    "sample",
    "model",
    "label",
    "score",
    "decision",
    "suggestion",
    "confirmed",
    "reason",
    "ms",
    "inference_ms",
    ...labels,
  ];
  const quote = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  return [
    keys.join(","),
    ...rows.map((r) => keys.map((k) => quote(r[k] ?? r.scores?.[k])).join(",")),
  ].join("\r\n");
}
export function duplicate(a, b) {
  return (
    a &&
    b &&
    a.length === b.length &&
    a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length < 12
  );
}
export const advice = {
  battery:
    "Check the item label. Ask a local battery collection service about the correct drop-off point.",
  electronics:
    "Check for reuse or repair first. For disposal, contact an authorised e-waste collection service.",
  footwear:
    "Consider reuse or a footwear collection programme. Ask your collector about mixed materials.",
  food: "Keep food scraps separate from wrappers. Follow your local organics or composting rules.",
  vegetation:
    "Keep garden cuttings separate from plastic bags. Ask about local green-waste pickup.",
  textile:
    "Keep fabric dry. Check whether it can be reused or taken to a textile collection point.",
  plastic:
    "Empty and rinse the container. Keep it dry and check which plastic types your local collector accepts.",
  cardboard:
    "Flatten clean, dry boxes and remove packing material. Separate any greasy sections.",
  glass:
    "Empty and rinse bottles and jars. Keep ceramics, mirrors and broken glass separate.",
  metal:
    "Empty and rinse food or drink cans. Keep pressurized containers and electronics separate.",
  paper:
    "Keep paper clean and dry. Remove plastic sleeves and separate food-stained sheets.",
  trash:
    "Check for recyclable parts first. Use residual waste only for ordinary, non-hazardous items.",
  unknown:
    "Retake the photo with one item in good light. Check the material with your local collector before disposal.",
};
export const reasons = {
  outside: "This may be outside the six supported materials.",
  exposure: "Try more even lighting. This photo is too dark or too bright.",
  detail: "Too little detail. Refocus on one item against a plain background.",
  uncertain: "No material reached 50%. Try a closer photo of just one item.",
  low: "Confidence is below 80%. Check the label or retake the photo.",
};
export function reply(q, r) {
  let t = q.toLowerCase();
  if (
    /hazard|batter|lithium|e-?waste|electronic|phone|sharp|needle|medical|chemical|aerosol|paint|bulb|broken/.test(
      t,
    )
  )
    return "Do not rely on a photo for hazardous waste. Keep the item separate and ask your local authority about an approved collection point. Batteries, sharps and electronics need specialist guidance.";
  if (/review|uncertain|unknown|low score/.test(t))
    return (
      (reasons[r?.reason] ||
        "Scores below 80% or a failed image or scope check trigger review.") +
      " You can confirm, correct or mark a result unknown. Reviews never retrain the model automatically."
    );
  if (/why|predict|model|confidence/.test(t) && r) {
    if (r.suggestion)
      return (
        "The review model flagged possible " +
        cap(r.suggestion).toLowerCase() +
        ". This category is outside the six primary materials. Inspect the item and confirm or correct the suggestion."
      );
    let [a, b] = sorted(r.scores);
    return a && b
      ? "The strongest visual match was " +
          cap(a[0]) +
          " (" +
          percent(a[1]) +
          "), followed by " +
          cap(b[0]) +
          " (" +
          percent(b[1]) +
          "). " +
          (reasons[r.reason] || "The score passed the 80% review threshold.") +
          " This model compares learned image features. It cannot verify composition."
      : "Scores are unavailable for this older record.";
  }
  if (/benefit|impact|segregat|environment/.test(t))
    return "Separating materials keeps food and liquids away from paper and other recyclables. That helps collection services recover more usable material. Scan counts alone cannot measure carbon savings.";
  const k =
    materials.find((k) => t.includes(k)) ||
    (/box|carton/.test(t)
      ? "cardboard"
      : /can\b/.test(t)
        ? "metal"
        : /news|magazine/.test(t)
          ? "paper"
          : null);
  if (k || /dispose|recycl|separate|rinse|clean|mistake|sort|this item/.test(t))
    return (
      advice[
        k || (r && (r.confirmed || r.suggestion || category(r))) || "unknown"
      ] + " Local rules vary. Check the collection service for your address."
    );
  return "I can explain a prediction, suggest disposal steps for the supported materials or help with a review. Try “How do I recycle glass?”";
}
