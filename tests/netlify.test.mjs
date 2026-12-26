import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { BlobsServer } from "@netlify/blobs/server";
import { setEnvironmentContext } from "@netlify/blobs";
import handler from "../netlify/functions/account.mjs";

test("Netlify accounts, isolation and scan review using the Blobs emulator", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "ecosort-"));
  const server = new BlobsServer({ directory });
  const { port } = await server.start();
  t.after(async () => {
    await server.stop();
    await rm(directory, { force: true, recursive: true });
  });
  setEnvironmentContext({
    apiURL: "http://127.0.0.1:" + port,
    token: "local-test",
    siteID: "ecosort-local",
  });
  function client() {
    let cookie = "";
    return async (path, method = "GET", data, status = 200, headers = {}) => {
      const req = new Request("https://example.test/api/" + path, {
        method,
        headers: { cookie, "x-ecosort": "4", ...headers },
        body: data && JSON.stringify(data),
      });
      const response = await handler(req, { ip: "127.0.0.1" });
      const body = await response.json();
      assert.equal(
        response.status,
        status,
        method + " " + path + " " + (body.detail || ""),
      );
      const c = response.headers.get("set-cookie");
      if (c) {
        assert.match(c, /HttpOnly; SameSite=Strict; Secure/);
        cookie = c.split(";")[0];
      }
      return body;
    };
  }
  const a = client(),
    b = client(),
    c = client();
  const alice = { username: "alice", password: randomUUID() };
  await a("history", "GET", null, 401);
  await a("register", "POST", alice, 403, { "sec-fetch-site": "cross-site" });
  await a("register", "POST", alice);
  assert.equal((await a("session")).username, "alice");
  await b("register", "POST", alice, 409);
  await b("login", "POST", { ...alice, password: randomUUID() }, 401);
  await b("register", "POST", { username: "bob", password: randomUUID() });
  const row = {
    id: randomUUID(),
    source: "sample",
    sample: "glass",
    model: "4.0",
    label: "glass",
    score: 0.55,
    reason: "low",
    ms: 50,
    inference_ms: 41,
    scores: {
      paper: 0,
      glass: 0.55,
      plastic: 0,
      cardboard: 0,
      metal: 0.45,
      trash: 0,
    },
  };
  const path = "history/" + row.id;
  await a("history", "POST", { ...row, score: 0.98 }, 422);
  await a("history", "POST", row);
  await a("history", "POST", row, 409);
  assert.equal((await a("history"))[0].decision, "pending");
  assert.deepEqual(await b("history"), []);
  await b(path, "DELETE", null, 404);
  await b(path, "PUT", { label: "metal" }, 409);
  await a(path, "PUT", { label: "glass" });
  await a(path, "PUT", { label: "metal" }, 409);
  await c("login", "POST", alice);
  await a("logout", "POST");
  await a("history", "GET", null, 401);
  await a("login", "POST", alice);
  assert.equal((await a("history"))[0].confirmed, "glass");
  await a(path, "DELETE");
  assert.deepEqual(await a("history"), []);
  await a("history", "POST", row);
  await a("history", "DELETE");
  assert.deepEqual(await a("history"), []);
  await a("account", "DELETE");
  assert.equal((await c("session")).username, null);
  await c("history", "GET", null, 401);
  await a("login", "POST", alice, 401);
  await a("register", "POST", alice);
  assert.deepEqual(await a("history"), []);
  assert.equal((await b("session")).username, "bob");
});
