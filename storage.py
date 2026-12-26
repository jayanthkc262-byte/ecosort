"""Single-user SQLite persistence, including forward migration of the original schema."""

from contextlib import contextmanager
import json
import sqlite3

COLUMNS = {
    "scores": "TEXT",
    "reason": "TEXT DEFAULT ''",
    "source": "TEXT DEFAULT 'upload'",
    "model": "TEXT DEFAULT '1.0'",
    "ms": "REAL",
    "inference_ms": "REAL",
    "sample": "TEXT",
    "suggestion": "TEXT",
}


@contextmanager
def connect(path):
    db = sqlite3.connect(path, timeout=10)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys=ON")
        with db:
            if db.execute("PRAGMA user_version").fetchone()[0] < 5:
                db.execute("BEGIN IMMEDIATE")
                db.execute("""CREATE TABLE IF NOT EXISTS predictions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL,score REAL NOT NULL,
                    decision TEXT NOT NULL, confirmed TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP)""")
                fields = {r[1] for r in db.execute("PRAGMA table_info(predictions)")}
                for name, spec in COLUMNS.items():
                    if name not in fields:
                        db.execute(
                            "ALTER TABLE predictions ADD COLUMN " + name + " " + spec
                        )
                db.execute("""CREATE TABLE IF NOT EXISTS feedback (
                    prediction INTEGER PRIMARY KEY REFERENCES predictions(id) ON DELETE CASCADE,
                    corrected_label TEXT NOT NULL, reviewed_at TEXT DEFAULT CURRENT_TIMESTAMP)""")
                db.execute(
                    "CREATE INDEX IF NOT EXISTS status_id ON predictions(decision,id DESC)"
                )
                db.execute("PRAGMA user_version=5")
            yield db
    finally:
        db.close()


def serialize(row):
    data = dict(row)
    if data["scores"]:
        data["scores"] = json.loads(data["scores"])
    data["created"] = data["created"].replace(" ", "T") + "Z"
    return data


def insert(path, data):
    with connect(path) as db:
        cursor = db.execute(
            """INSERT INTO predictions(label,score,scores,decision,reason,source,model,ms,inference_ms,sample,suggestion)
                              VALUES(:label,:score,:scores,:decision,:reason,:source,:model,:ms,:inference_ms,:sample,:suggestion)""",
            {**data, "scores": json.dumps(data["scores"])},
        )
        return serialize(
            db.execute(
                "SELECT * FROM predictions WHERE id=?", (cursor.lastrowid,)
            ).fetchone()
        )


def rows(path, limit=1000, offset=0):
    with connect(path) as db:
        return [
            serialize(r)
            for r in db.execute(
                "SELECT * FROM predictions ORDER BY id DESC LIMIT ? OFFSET ?",
                (limit, offset),
            )
        ]
