import * as ort from "./runtime.mjs";

ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;

export const labels = [
  "cardboard",
  "glass",
  "metal",
  "paper",
  "plastic",
  "trash",
];
const side = 224;
const mean = [0.485, 0.456, 0.406];
const sd = [0.229, 0.224, 0.225];
let loading;

async function read(name, zipped) {
  const response = await fetch(new URL(name, import.meta.url));
  if (!response.ok) throw Error("Failed to load model asset " + name);
  if (!zipped) return response.arrayBuffer();
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

export function ready() {
  if (!loading)
    loading = Promise.all([
      read("wasm.bin", true),
      read("mobile.bin", true),
      read("head.bin", false),
      read("spec.json", false),
      read("specialist.bin", false),
      read("review.bin", false),
    ])
      .then(async ([runtime, features, head, manifest, extra, extended]) => {
        ort.env.wasm.wasmBinary = new Uint8Array(runtime);
        const session = await ort.InferenceSession.create(
          new Uint8Array(features),
          {
            executionProviders: ["wasm"],
            graphOptimizationLevel: "all",
          },
        );
        const spec = JSON.parse(new TextDecoder().decode(manifest)),
          params = new Float64Array(head);
        if (
          spec.labels.join() !== labels.join() ||
          ![1, 2].includes(spec.views) ||
          params.length !== 7 * spec.width + 8 ||
          params[6 * spec.width + 6] <= 0 ||
          !params.every(Number.isFinite)
        )
          throw Error("Invalid model parameters");
        return {
          session,
          params,
          spec,
          extra: new Float64Array(extra),
          extended: new Float32Array(extended),
        };
      })
      .catch((err) => {
        loading = null;
        throw err;
      });
  return loading;
}

// Separable, antialiased bilinear interpolation as in the Python preprocessing.
function coefficients(n) {
  const scale = n / side,
    support = Math.max(1, scale);
  return Array.from({ length: side }, (_, i) => {
    const center = (i + 0.5) * scale;
    const lo = Math.max(0, Math.floor(center - support + 0.5));
    const hi = Math.min(n, Math.floor(center + support + 0.5));
    const w = [];
    let sum = 0;
    for (let k = lo; k < hi; k++) {
      const v = Math.max(0, 1 - Math.abs((k + 0.5 - center) / support));
      w.push(v);
      sum += v;
    }
    return {
      lo,
      weights: w.map((a) => Math.round((4194304 * a) / sum) / 4194304),
    };
  });
}
export function preprocess(rgba, w, h) {
  const col = coefficients(w),
    row = coefficients(h);
  const temp = new Uint8Array(h * side * 3);
  const pixels = side * side,
    data = new Float32Array(pixels * 6);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < side; x++) {
      const { lo, weights } = col[x];
      let src = 4 * (y * w + lo),
        dst = (y * side + x) * 3;
      for (let c = 0; c < 3; c++) {
        let a = 0;
        for (let j = 0; j < weights.length; j++)
          a += rgba[src + c + j * 4] * weights[j];
        temp[dst + c] = Math.round(a);
      }
    }
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const { lo, weights } = row[y];
      let src = (lo * side + x) * 3;
      for (let c = 0; c < 3; c++) {
        let a = 0;
        for (let j = 0; j < weights.length; j++)
          a += temp[src + c + side * 3 * j] * weights[j];
        const v = (Math.round(a) / 255 - mean[c]) / sd[c];
        data[c * pixels + y * side + x] = v;
        data[(3 + c) * pixels + y * side + (side - 1 - x)] = v;
      }
    }
  return data;
}

export function quality(batch) {
  const n = side * side,
    values = new Float32Array(n);
  let sum = 0,
    sq = 0,
    diff = 0;
  for (let i = 0; i < n; i++) {
    let value = 0;
    for (let c = 0; c < 3; c++)
      value += (batch[c * n + i] * sd[c] + mean[c]) * 85;
    values[i] = value;
    sum += value;
    sq += value * value;
    if (i % side) diff += Math.abs(value - values[i - 1]);
    if (i >= side) diff += Math.abs(value - values[i - side]);
  }
  const avg = sum / n;
  return avg < 22 || avg > 249
    ? "exposure"
    : sq / n - avg * avg < 81 || diff / (side * (side - 1)) < 1
      ? "detail"
      : "";
}

export async function inference(batch) {
  const { session, params, spec, extra, extended } = await ready();
  const { views, width: d } = spec,
    issue = quality(batch);
  const start = performance.now();
  const input = new ort.Tensor(
    "float32",
    batch.subarray(0, views * 3 * side * side),
    [views, 3, side, side],
  );
  const result = await session.run({ [session.inputNames[0]]: input });
  const f = result[session.outputNames[0]].data;
  if (f.length !== d * views) throw Error("Model shape mismatch");
  const logits = Array.from(params.slice(6 * d, 6 * d + 6));
  let gate = params[7 * d + 7];
  for (let j = 0; j < d; j++) {
    const x = views === 2 ? (f[j] + f[d + j]) * 0.5 : f[j];
    for (let k = 0; k < 6; k++) logits[k] += params[k * d + j] * x;
    gate += params[6 * d + 7 + j] * x;
  }
  const mx = Math.max(...logits);
  const e = logits.map((z) => Math.exp((z - mx) / params[6 * d + 6]));
  const sum = e.reduce((a, b) => a + b, 0);
  if (!Number.isFinite(sum)) throw Error("Invalid model output");
  const scores = Object.fromEntries(
    labels.map((label, i) => [label, e[i] / sum]),
  );
  const top = labels[logits.indexOf(mx)],
    score = scores[top];
  let reason =
    issue ||
    (gate >= 0
      ? "outside"
      : score < 0.5
        ? "uncertain"
        : score < 0.8
          ? "low"
          : "");
  let suggestion = "";
  if (reason === "outside") {
    const z = [0, 1, 2].map((k) => {
      let v = extra[2880 + k];
      for (let j = 0; j < 960; j++) v += extra[k * 960 + j] * f[j];
      return v;
    });
    const mx = Math.max(...z);
    if (1 / z.reduce((s, l) => s + Math.exp(l - mx), 0) >= 0.8)
      suggestion = ["food", "textile", "vegetation"][z.indexOf(mx)];
  }
  if (!issue) {
    const group = extendedReview(extended, f);
    if (group) {
      suggestion = group;
      reason = "outside";
    }
  }
  return {
    scores,
    suggestion,
    label: reason && reason !== "low" ? "unknown" : top,
    score,
    reason,
    decision: reason ? "pending" : "accepted",
    model: spec.version,
    inference_ms: performance.now() - start,
  };
}

export function validateHeader(bytes) {
  const v = new DataView(bytes),
    u = (i) => v.getUint8(i),
    word = (i) => v.getUint16(i),
    num = (i) => v.getUint32(i);
  if (bytes.byteLength < 24) throw Error("invalid");
  let w, h;
  if (num(0) === 0x89504e47 && num(4) === 0x0d0a1a0a) {
    w = num(16);
    h = num(20);
    for (let i = 8; i + 8 <= v.byteLength; i += num(i) + 12) {
      if (num(i + 4) === 0x6163544c) throw Error("invalid");
      if (num(i + 4) === 0x49444154) break;
    }
  } else if (word(0) === 0xffd8) {
    let p = 2;
    while (p + 9 < v.byteLength && u(p) === 255) {
      if (u(p + 1) === 255) {
        p++;
        continue;
      }
      if ([192, 193, 194].includes(u(p + 1))) {
        w = word(p + 7);
        h = word(p + 5);
        break;
      }
      if (word(p + 2) < 2) break;
      p += word(p + 2) + 2;
    }
  } else if (
    num(0) === 0x52494646 &&
    num(8) === 0x57454250 &&
    v.byteLength >= 30
  ) {
    if (num(12) === 0x56503858) {
      if (u(20) & 2) throw Error("invalid");
      w = 1 + (v.getUint32(23, true) >>> 8);
      h = 1 + (v.getUint32(26, true) >>> 8);
    } else if (num(12) === 0x5650384c) {
      const n = v.getUint32(21, true);
      w = 1 + (n & 16383);
      h = 1 + ((n >>> 14) & 16383);
    } else if (num(12) === 0x56503820) {
      w = v.getUint16(26, true) & 16383;
      h = v.getUint16(28, true) & 16383;
    }
  }
  if (!w || !h) throw Error("invalid");
  if (w * h > 16000000 || Math.min(w, h) < 32 || Math.max(w, h) > 16384)
    throw Error("size");
}

export async function predict(blob) {
  if (blob.size > 8388608) throw Error("big");
  validateHeader(await blob.arrayBuffer());
  await ready();
  const start = performance.now();
  let img;
  try {
    img = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    throw Error("invalid");
  }
  const w = img.width,
    h = img.height;
  if (w * h > 16000000 || Math.min(w, h) < 32 || Math.max(w, h) > 16384) {
    img.close();
    throw Error("size");
  }
  const surface =
    typeof OffscreenCanvas === "function"
      ? new OffscreenCanvas(w, h)
      : document.createElement("canvas");
  surface.width = w;
  surface.height = h;
  const ctx = surface.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0);
  img.close();
  const rgba = ctx.getImageData(0, 0, w, h).data;
  surface.width = surface.height = 1;
  const out = await inference(preprocess(rgba, w, h));
  return { ...out, ms: performance.now() - start };
}

import { decode as decodeItems, toInput } from "./locate.mjs";
let detector;
export async function locate(rgba) {
  if (!detector)
    detector = Promise.all([
      ready(),
      read("items.bin", true),
      read("items.json", false),
    ])
      .then(async ([_, bytes, meta]) => {
        const session = await ort.InferenceSession.create(
          new Uint8Array(bytes),
          { executionProviders: ["wasm"], graphOptimizationLevel: "all" },
        );
        return {
          session,
          threshold: JSON.parse(new TextDecoder().decode(meta)).threshold,
        };
      })
      .catch((e) => {
        detector = null;
        throw e;
      });
  const { session, threshold } = await detector;
  if (!rgba) return true;
  const outputs = await session.run({
    pixels: new ort.Tensor("float32", toInput(rgba), [1, 3, 320, 320]),
  });
  return decodeItems(outputs.grid.data, threshold);
}

export function extendedReview(weights, f) {
  if (weights.length !== 3845) throw Error("Invalid extended review model.");
  const z = [];
  for (let j = 0; j < 4; j++) {
    let value = weights[3840 + j];
    for (let k = 0; k < 960; k++) value += weights[j * 960 + k] * f[k];
    z.push(value);
  }
  const top = Math.max(...z);
  const p = 1 / z.reduce((a, b) => a + Math.exp(b - top), 0);
  return p >= weights[3844]
    ? ["", "battery", "footwear", "electronics"][z.indexOf(top)]
    : "";
}
