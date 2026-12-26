export const local = !!document.querySelector('meta[name="local-api"]');
export async function api(path, options) {
  const response = await fetch("/api/" + path, {
    ...options,
    headers: { "X-EcoSort": "4", ...options?.headers },
  });
  if (!response.ok) {
    const e = await response.json().catch(() => ({}));
    throw Error(
      response.status === 400
        ? "invalid"
        : response.status === 413
          ? "big"
          : typeof e.detail === "string"
            ? e.detail
            : "Request failed",
    );
  }
  return response.json();
}
let worker,
  serial = 0,
  fallback = false;
const pending = new Map();
async function job(blob, scene = false) {
  if (fallback || !window.Worker) {
    const m = await import("./engine/classifier.mjs");
    return scene
      ? m.locate(blob)
      : blob
        ? m.predict(blob)
        : m.ready().then(() => true);
  }
  if (!worker) {
    try {
      worker = new Worker(new URL("engine/worker.mjs", document.baseURI), {
        type: "module",
      });
    } catch {
      fallback = true;
      return job(blob, scene);
    }
    worker.onmessage = ({ data: { id, error, out } }) => {
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (error === "compat") {
        fallback = true;
        p.resolve(job(p.blob, p.scene));
      } else if (error) p.reject(Error(error));
      else p.resolve(out);
    };
    worker.onerror = () => {
      worker.terminate();
      worker = null;
      fallback = true;
      for (const [, p] of pending) p.resolve(job(p.blob, p.scene));
      pending.clear();
    };
  }
  return new Promise((resolve, reject) => {
    const id = ++serial;
    pending.set(id, { resolve, reject, blob, scene });
    worker.postMessage({ id, blob, scene });
  });
}
export const locate = (rgba) => job(rgba, true);
export const warm = () => (local ? api("health") : job(null));
export async function classify(blob, source, sample, save) {
  if (blob.size > 8388608) throw Error("big");
  if (
    ![
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/octet-stream",
      "",
    ].includes(blob.type)
  )
    throw Error("invalid");
  const result = local
    ? await api("predict?" + new URLSearchParams({ source, sample, save }), {
        method: "POST",
        body: blob,
      })
    : await job(blob);
  return {
    ...result,
    source,
    sample,
    created: result.created || new Date().toISOString(),
    id: result.id || crypto.randomUUID(),
    saved: save,
  };
}
export const read = (key, def) => {
  try {
    return JSON.parse(localStorage.getItem("eco4-" + key) ?? "null") ?? def;
  } catch {
    return def;
  }
};
export const write = (key, val) => {
  try {
    localStorage.setItem("eco4-" + key, JSON.stringify(val));
    return true;
  } catch {
    return false;
  }
};
