import { getStore } from "@netlify/blobs";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";

export const config = { path: "/api/*" };
const classes = ["cardboard", "glass", "metal", "paper", "plastic", "trash"];
const score = z.number().finite().min(0).max(1);
const material = z.enum([
  ...classes,
  "unknown",
  "food",
  "textile",
  "vegetation","battery","footwear","electronics",
]);
const auth = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,32}$/),
  password: z.string().min(10).max(128),
});
const scan = z.object({
  id: z.string().uuid(),
  source: z.enum(["sample", "batch", "upload", "camera","scene"]),
  sample: z.string().regex(/^[a-z0-9]{0,24}$/),
  suggestion: z.enum(["", "food", "textile", "vegetation","battery","footwear","electronics"]).optional(),
  label: z.enum([...classes, "unknown"]),
  score,
  ms: z.number().finite().nonnegative(),
  inference_ms: z.number().finite().nonnegative(),
  scores: z.object(Object.fromEntries(classes.map((m) => [m, score]))),
  reason: z.enum(["", "low", "outside", "uncertain", "exposure", "detail"]),
  model: z.literal("4.0"),
});
const hash = (s) => createHash("sha256").update(s).digest("hex");
const random = () => randomBytes(32).toString("hex");
const derive = promisify(scrypt);
const reply = (data, status = 200, cookie) => {
  const headers = {
    "cache-control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (cookie) headers["Set-Cookie"] = cookie;
  return Response.json(data, { status, headers });
};
const fail = (detail, status) => reply({ detail }, status);
const conflict = () =>
  fail("Account changed during this request. Please retry.", 409);
const read = (store, key) => store.getWithMetadata(key, { type: "json" });
const update = async (store, key, prev, data) => {
  const options = prev ? { onlyIfMatch: prev.etag } : { onlyIfNew: true };
  return (await store.setJSON(key, data, options)).modified;
};
async function allow(store, ip, now) {
  const key = "limit-" + hash(ip);
  const minute = Math.floor(now / 60000);
  for (let tries = 0; tries < 4; tries++) {
    const prev = await read(store, key);
    const count = prev?.data.minute === minute ? prev.data.count + 1 : 1;
    if (count > 12) return false;
    if (await update(store, key, prev, { minute, count })) return true;
  }
  return false;
}
async function route(req, context) {
  const url = new URL(req.url);
  if (!url.pathname.startsWith("/api/")) return fail("Not found", 404);
  const op = req.method + " " + url.pathname.slice(5);
  if (req.method !== "GET") {
    if (
      req.headers.get("sec-fetch-site") === "cross-site" ||
      req.headers.get("x-ecosort") !== "4"
    )
      return fail("Request refused", 403);
    if (Number(req.headers.get("content-length") || 0) > 4096)
      return fail("Request too large", 413);
  }
  const store = getStore({ name: "ecosort-accounts", consistency: "strong" });
  const now = Date.now();
  const attrs =
    "; Path=/; HttpOnly; SameSite=Strict" +
    (url.protocol === "https:" ? "; Secure" : "");
  const clear = "eco=; Max-Age=0" + attrs;
  const body = async () => {
    const raw = await req.text();
    if (Buffer.byteLength(raw) > 4096) throw new SyntaxError();
    return JSON.parse(raw);
  };
  if (op === "POST register" || op === "POST login") {
    if (!(await allow(store, context.ip || "local", now)))
      return fail("Please wait a minute and try again.", 429);
    const parsed = auth.safeParse(await body());
    if (!parsed.success)
      return fail(
        "Use 3–32 letters, numbers or underscores and a 10–128 character password.",
        422,
      );
    const { username, password } = parsed.data;
    const key = hash(username);
    const prev = await read(store, key);
    const existing = prev?.data.username ? prev.data : null;
    const salt = existing?.salt || random();
    const verifier = await derive(password, salt, 32, { N: 16384, r: 8, p: 5 });
    if (op === "POST register") {
      if (existing) return fail("Username unavailable. Choose another.", 409);
    } else if (
      !existing ||
      !timingSafeEqual(verifier, Buffer.from(existing.verifier, "hex"))
    ) {
      return fail("Username or password is incorrect.", 401);
    }
    const account = existing || {
      username,
      salt,
      verifier: verifier.toString("hex"),
      sessions: [],
      rows: [],
    };
    const token = random();
    account.sessions = account.sessions
      .filter((s) => s.expires > now)
      .slice(-7);
    account.sessions.push({ digest: hash(token), expires: now + 86400000 });
    if (!(await update(store, key, prev, account))) return conflict();
    return reply(
      { username },
      200,
      "eco=" + key + "." + token + "; Max-Age=86400" + attrs,
    );
  }
  const cookie = req.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)eco=([0-9a-f]{64})\.([0-9a-f]{64})(?:;|$)/);
  const key = cookie?.[1],
    digest = hash(cookie?.[2] || "");
  const prev = key ? await read(store, key) : null;
  const account = prev?.data;
  const signed = account?.sessions?.some(
    (s) => s.digest === digest && s.expires > now,
  );
  if (op === "GET session")
    return reply({ username: signed ? account.username : null });
  if (!signed)
    return op === "POST logout"
      ? reply({}, 200, clear)
      : fail("Sign in again to access your history.", 401);
  const save = async (next, result, expire = false) =>
    (await update(store, key, prev, next))
      ? reply(result, 200, expire ? clear : undefined)
      : conflict();
  if (op === "POST logout") {
    account.sessions = account.sessions.filter(
      (s) => s.digest !== digest && s.expires > now,
    );
    return save(account, {}, true);
  }
  // Conditional replacement clears all personal fields without a race with re-registration.
  if (op === "DELETE account") return save({ deleted: random() }, {}, true);
  const rows = account.rows;
  if (op === "GET history") {
    const offset = Math.max(
      0,
      Number.parseInt(url.searchParams.get("offset"), 10) || 0,
    );
    return reply(rows.slice(offset, offset + 1000));
  }
  if (op === "POST history") {
    const item = scan.parse(await body()),
      values = Object.values(item.scores);
    if (
      Math.abs(values.reduce((a, b) => a + b, 0) - 1) > 0.0001 ||
      Math.abs(Math.max(...values) - item.score) > 0.0001
    )
      return fail("Invalid scores", 422);
    if (rows.some((r) => r.id === item.id)) return fail("Already saved.", 409);
    if (rows.length >= 2000)
      return fail(
        "History full. Export and delete older scans to save new ones.",
        409,
      );
    const result = {
      ...item,
      created: new Date(now).toISOString(),
      decision:
        item.reason || item.score < 0.8 || item.label === "unknown"
          ? "pending"
          : "accepted",
    };
    rows.unshift(result);
    return save(account, result);
  }
  if (op === "DELETE history") return save({ ...account, rows: [] }, {});
  const id = url.pathname.match(/^\/api\/history\/([a-f0-9-]{36})$/i)?.[1];
  if (id) {
    const index = rows.findIndex((r) => r.id === id);
    if (req.method === "DELETE" && index >= 0) {
      rows.splice(index, 1);
      return save(account, {});
    }
    if (req.method === "PUT") {
      if (index < 0 || rows[index].confirmed)
        return fail("Missing or previously reviewed record.", 409);
      const result = {
        confirmed: material.parse((await body())?.label),
        decision: "reviewed",
      };
      Object.assign(rows[index], result);
      return save(account, result);
    }
  }
  return fail("Not found", 404);
}
export default async function handler(req, context) {
  try {
    return await route(req, context);
  } catch (e) {
    if (e instanceof SyntaxError || e instanceof z.ZodError)
      return fail("Invalid request.", 422);
    console.error("EcoSort account operation failed", e?.name);
    return fail("Service unavailable. Try again shortly.", 503);
  }
}
