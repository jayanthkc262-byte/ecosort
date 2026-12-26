"""FastAPI edition of EcoSort. Intended for one trusted user's machine."""

import csv
from collections import defaultdict, deque
from functools import lru_cache
from io import StringIO
import json
import logging
import os
from pathlib import Path
from threading import Timer
import time
from typing import Literal
import webbrowser

from fastapi import FastAPI, HTTPException, Request, Query
from fastapi.responses import HTMLResponse, Response, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from PIL import Image
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.middleware.cors import CORSMiddleware
from classifier import ROOT, LABELS, THRESHOLD, engine, analyze, head
import storage
import accounts

app = FastAPI(title="EcoSort", version="4.0")
DB = Path(os.getenv("ECOSORT_DB", str(ROOT / "history.sqlite3")))
LIMIT = 8 * 1024 * 1024
RATE = int(os.getenv("ECOSORT_RATE", "90"))
visits = defaultdict(deque)
model = lru_cache(maxsize=1)(engine)
log = logging.getLogger("uvicorn.error")
origins = [x for x in os.getenv("ECOSORT_ORIGINS", "").split(",") if x and x != "*"]
if origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Content-Type"],
    )
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=os.getenv("ECOSORT_HOSTS", "localhost,127.0.0.1,testserver").split(
        ","
    ),
)
site = ROOT / "docs"
app.mount("/assets", StaticFiles(directory=site), name="assets")
app.mount("/samples", StaticFiles(directory=ROOT / "samples"), name="samples")


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("origin")
        if (
            origin
            and origin != str(request.base_url).rstrip("/")
            and origin not in origins
        ):
            return JSONResponse({"detail": "Untrusted origin"}, 403)
        auth = request.url.path in ("/api/register", "/api/login")
        times = visits[(request.client.host if request.client else "local", auth)]
        now = time.monotonic()
        while times and times[0] <= now - 60:
            times.popleft()
        if len(times) >= (12 if auth else RATE):
            return JSONResponse(
                {"detail": "Too many requests. Try again in a minute."}, 429
            )
        times.append(now)
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


def token_of(request):
    return request.cookies.get("eco4", "")


def user_db(request):
    identity = accounts.user(DB, token_of(request))
    if not identity:
        raise HTTPException(401, "Sign in to access history.")
    return DB.with_name(DB.stem + "-" + identity[1] + ".sqlite3")


@app.get("/api/session")
def session(request: Request):
    identity = accounts.user(DB, token_of(request))
    return dict(username=identity[0] if identity else None)


@app.post("/api/register")
def register(request: Request, response: Response, body: accounts.Credentials):
    return accounts.login(DB, body, response, True, token_of(request))


@app.post("/api/login")
def login(request: Request, response: Response, body: accounts.Credentials):
    return accounts.login(DB, body, response, False, token_of(request))


@app.post("/api/logout")
def logout(request: Request, response: Response):
    return accounts.logout(DB, token_of(request), response)


@app.delete("/api/account")
def remove_account(request: Request, response: Response):
    path = user_db(request)
    result = accounts.logout(DB, token_of(request), response, True)
    path.unlink(missing_ok=True)
    return result


def needs_review(confidence):
    return confidence < THRESHOLD


@app.get("/", include_in_schema=False)
def home():
    return HTMLResponse(
        (site / "index.html")
        .read_text(encoding="utf8")
        .replace(
            "<head>",
            '<head><base href="/assets/"><meta name="local-api" content="true">',
        )
    )


@app.get("/api/evaluation")
def evaluation():
    return json.loads((ROOT / "model/evaluation.json").read_text())


@app.get("/api/health")
def health():
    session = model()
    return dict(
        ready=True, views=int(head()["views"]), runtime=session.get_providers()[0]
    )


@app.get("/api/history")
def history(
    request: Request,
    limit: int = Query(1000, ge=1, le=5000),
    offset: int = Query(0, ge=0),
):
    return storage.rows(user_db(request), limit, offset)


@app.get("/api/history.csv")
def export(request: Request):
    output = StringIO()
    fields = [
        "id",
        "created",
        "source",
        "model",
        "label",
        "score",
        "decision",
        "confirmed",
        "reason",
        "ms",
        "inference_ms",
    ]
    writer = csv.DictWriter(output, fields, extrasaction="ignore")
    writer.writeheader()
    writer.writerows(storage.rows(user_db(request), -1))
    return Response(
        output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=ecosort.csv"},
    )


@app.delete("/api/history")
def clear(request: Request):
    with storage.connect(user_db(request)) as db:
        return dict(deleted=db.execute("DELETE FROM predictions").rowcount)


@app.delete("/api/history/{item_id}")
def delete(request: Request, item_id: int):
    with storage.connect(user_db(request)) as db:
        if not db.execute("DELETE FROM predictions WHERE id=?", (item_id,)).rowcount:
            raise HTTPException(404, "Prediction not found.")
    return {"deleted": 1}


def classify(raw, source, save, sample, path):
    try:
        result = analyze(model(), raw)
    except (
        OSError,
        ValueError,
        Image.DecompressionBombError,
        SyntaxError,
        OverflowError,
    ) as exc:
        raise HTTPException(
            400, "Use a readable still JPEG, PNG or WebP (32 px to 16 MP)."
        ) from exc
    result.update(source=source, sample=sample)
    log.info(
        json.dumps(
            dict(
                event="prediction",
                ms=result["ms"],
                decision=result["decision"],
                stored=save,
            )
        )
    )
    return storage.insert(path, result) if save else result


@app.post(
    "/api/predict",
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "application/octet-stream": {
                    "schema": {"type": "string", "format": "binary"}
                }
            },
        }
    },
)
async def classify_image(
    request: Request,
    save: bool = True,
    source: Literal["upload", "batch", "camera", "scene", "sample"] = "upload",
    sample: str = Query("", pattern=r"^[a-z0-9]{0,24}$"),
):
    """Submit one binary still image. Batch clients queue individual requests."""
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > LIMIT:
            raise HTTPException(413, "Choose a file up to 8 MB.")
        raw.extend(chunk)
    path = await run_in_threadpool(user_db, request) if save else None
    return await run_in_threadpool(classify, bytes(raw), source, save, sample, path)


class Review(BaseModel):
    label: str


@app.put("/api/history/{item_id}")
def review(request: Request, item_id: int, body: Review):
    if body.label not in (
        *LABELS,
        "unknown",
        "food",
        "textile",
        "vegetation",
        "battery",
        "footwear",
        "electronics",
    ):
        raise HTTPException(422, "Unknown category.")
    with storage.connect(user_db(request)) as db:
        cursor = db.execute(
            """UPDATE predictions SET confirmed=?,decision='reviewed'
                              WHERE id=? AND confirmed IS NULL""",
            (body.label, item_id),
        )
        row = db.execute("SELECT * FROM predictions WHERE id=?", (item_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Prediction not found.")
        if cursor.rowcount != 1:
            raise HTTPException(409, "Already reviewed.")
        db.execute(
            "INSERT INTO feedback(prediction,corrected_label) VALUES(?,?)",
            (item_id, body.label),
        )
        return storage.serialize(row)


app.mount("/", StaticFiles(directory=site), name="browser")

if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("ECOSORT_PORT", "8001"))
    model()
    head()
    Timer(1.5, webbrowser.open, args=(f"http://127.0.0.1:{port}",)).start()
    uvicorn.run(app, host="127.0.0.1", port=port)
