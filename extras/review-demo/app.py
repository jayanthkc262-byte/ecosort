"""Local review service for six-class prediction metadata. No model or images required."""
import sqlite3
from contextlib import closing
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field

from review_policy import needs_review

HERE = Path(__file__).resolve().parent


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    class_id: int = Field(ge=0, le=5)


class Prediction(Decision):
    confidence: float = Field(ge=0, le=1, allow_inf_nan=False)


def create_app(path):
    api = FastAPI(title="EcoSort Review", version="1.0")

    def connect():
        db = sqlite3.connect(path)
        db.row_factory = sqlite3.Row
        return db

    with closing(connect()) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS predictions (
            id INTEGER PRIMARY KEY, class_id INTEGER NOT NULL,
            confidence REAL NOT NULL, status TEXT NOT NULL, final_id INTEGER)""")

    @api.get("/", include_in_schema=False)
    def home():
        return FileResponse(HERE / "index.html")

    @api.post("/predictions", status_code=201)
    def submit(item: Prediction):
        review = needs_review(item.confidence)
        with closing(connect()) as db, db:
            new = db.execute(
                "INSERT INTO predictions(class_id,confidence,status,final_id) VALUES(?,?,?,?)",
                (item.class_id, item.confidence, "pending" if review else "accepted",
                 None if review else item.class_id))
            return dict(db.execute("SELECT * FROM predictions WHERE id=?", (new.lastrowid,)).fetchone())

    @api.get("/reviews")
    def pending(limit: int = Query(25, ge=1, le=100)):
        with closing(connect()) as db:
            return [dict(r) for r in db.execute(
                "SELECT * FROM predictions WHERE status='pending' ORDER BY id LIMIT ?", (limit,))]

    @api.put("/reviews/{number}")
    def resolve(number: int, answer: Decision):
        with closing(connect()) as db, db:
            changed = db.execute(
                "UPDATE predictions SET final_id=?,status='reviewed' WHERE id=? AND status='pending'",
                (answer.class_id, number))
            row = db.execute("SELECT * FROM predictions WHERE id=?", (number,)).fetchone()
            if not row:
                raise HTTPException(404, "Unknown prediction")
            if not changed.rowcount:
                raise HTTPException(409, "Prediction is not pending")
            return dict(row)

    @api.get("/summary")
    def summary():
        with closing(connect()) as db:
            counts = dict.fromkeys(["pending", "accepted", "reviewed"], 0)
            counts.update(dict(db.execute("SELECT status, count(*) FROM predictions GROUP BY status")))
            counts["corrected"] = db.execute(
                "SELECT count(*) FROM predictions WHERE status='reviewed' AND class_id<>final_id"
            ).fetchone()[0]
            return counts

    return api


def local():
    return create_app(HERE / "demo.sqlite3")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(local(), host="127.0.0.1", port=8000)
