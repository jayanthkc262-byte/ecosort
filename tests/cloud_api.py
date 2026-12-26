"""HTTP integration tests against the project's hosted account API. Creates ephemeral QA users."""

import secrets, uuid, sys, httpx

endpoint = sys.argv[1].rstrip("/") + "/api/"


def browser():
    return httpx.Client(
        base_url=endpoint,
        trust_env=not endpoint.startswith("http://127.0.0.1:"),
        headers={"X-EcoSort": "4"},
        timeout=30,
    )


def ok(r, expected=200):
    if r.status_code != expected:
        raise AssertionError((r.request.url.path, r.status_code, r.text[:120]))
    return r.json()


a, b = browser(), browser()
creds = dict(username="ecoqa_" + secrets.token_hex(6), password=secrets.token_hex(18))
other = dict(username="ecoqa_" + secrets.token_hex(6), password=secrets.token_hex(18))
try:
    ok(a.get("history"), 401)
    ok(a.post("register", json=creds))
    assert ok(a.get("session"))["username"] == creds["username"]
    print("Account registration and session OK")
    ok(b.post("register", json=other))
    # Test-only metadata, removed in finally. Never used for training or benchmark results.
    data = dict(
        id=str(uuid.uuid4()),
        scores=dict(glass=0.55, metal=0.45, cardboard=0, paper=0, plastic=0, trash=0),
        source="sample",
        sample="glass",
        model="4.0",
        label="glass",
        score=0.55,
        reason="low",
        ms=5,
        inference_ms=3,
    )
    ok(a.post("history", json=data))
    key = "history/" + data["id"]
    assert ok(b.get("history")) == []
    ok(b.put(key, json={"label": "metal"}), 409)
    ok(b.delete(key), 404)
    assert ok(a.get("history"))[0]["decision"] == "pending"
    print("User isolation OK")
    ok(a.put(key, json={"label": "metal"}))
    ok(a.put(key, json={"label": "glass"}), 409)
    ok(a.post("logout"))
    ok(a.get("history"), 401)
    ok(a.post("login", json=creds))
    item = ok(a.get("history"))[0]
    assert item["confirmed"] == "metal" and item["label"] == "glass"
    print("Persistence and review OK")
    ok(a.delete(key))
    assert not ok(a.get("history"))
    ok(a.post("history", json=data))
    ok(a.delete("history"))
    assert not ok(a.get("history"))
    print("Deletion OK")
    example = dict(
        data,
        id=str(uuid.uuid4()),
        sample="",
        source="scene",
        label="unknown",
        reason="outside",
        suggestion="battery",
    )
    ok(a.post("history", json=example))
    uri = "history/" + example["id"]
    ok(a.put(uri, json={"label": "electronics"}))
    assert ok(a.get("history"))[0]["confirmed"] == "electronics"
    assert not ok(b.get("history"))
    ok(a.delete(uri))
    print("Scene persistence and extra review categories OK")
finally:
    for client, user in [(a, creds), (b, other)]:
        if client.cookies:
            me = client.get("session").json().get("username")
            if me == user["username"]:
                ok(client.delete("account"))
                assert not ok(client.get("session"))["username"]
        client.close()
