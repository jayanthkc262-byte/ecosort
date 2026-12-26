import io, tempfile, unittest, sqlite3
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
import numpy as np
from fastapi.testclient import TestClient
from PIL import Image
from classifier import ROOT, prepare, analyze, head, decision, LABELS
import app, storage


class UpgradeTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        switch = patch.object(app, "DB", Path(temp.name) / "qa.db")
        switch.start()
        self.addCleanup(switch.stop)
        app.visits.clear()
        self.c = TestClient(app.app)
        self.addCleanup(self.c.close)
        self.creds = {"username": "qa_account", "password": "temporary-qa-only"}
        self.img = (ROOT / "samples/paper.jpg").read_bytes()

    def register(self):
        self.assertEqual(self.c.post("/api/register", json=self.creds).status_code, 200)

    def test_private_records(self):
        for path in ("/api/history", "/api/history.csv"):
            self.assertEqual(self.c.get(path).status_code, 401)
        self.assertEqual(self.c.post("/api/predict", content=self.img).status_code, 401)

    def test_guest_no_persistence(self):
        r = self.c.post("/api/predict?save=false", content=self.img).json()
        self.assertNotIn("id", r)
        self.assertFalse(list(app.DB.parent.iterdir()))

    def test_two_users(self):
        self.register()
        r = self.c.post("/api/predict", content=self.img).json()
        with TestClient(app.app) as b:
            b.post("/api/register", json=dict(self.creds, username="second"))
            self.assertEqual(b.get("/api/history").json(), [])
            uri = "/api/history/" + str(r["id"])
            self.assertEqual(b.delete(uri).status_code, 404)
            self.assertEqual(b.put(uri, json={"label": "metal"}).status_code, 404)
        self.assertEqual(len(self.c.get("/api/history").json()), 1)

    def test_login_logout(self):
        self.register()
        self.assertIn(
            "HttpOnly", self.c.post("/api/login", json=self.creds).headers["set-cookie"]
        )
        self.c.post("/api/logout")
        self.assertIsNone(self.c.get("/api/session").json()["username"])
        self.assertEqual(
            self.c.post(
                "/api/login", json=dict(self.creds, password="incorrect pass")
            ).status_code,
            401,
        )
        self.assertEqual(self.c.post("/api/login", json=self.creds).status_code, 200)

    def test_account_deletion(self):
        self.register()
        self.c.post("/api/predict", content=self.img)
        self.assertEqual(self.c.delete("/api/account").status_code, 200)
        self.assertEqual(self.c.post("/api/login", json=self.creds).status_code, 401)
        self.assertFalse(list(app.DB.parent.glob("*.sqlite3")))

    def test_invalid_credentials(self):
        self.assertEqual(
            self.c.post(
                "/api/register", json={"username": "x", "password": "x"}
            ).status_code,
            422,
        )
        self.register()
        self.assertEqual(self.c.post("/api/register", json=self.creds).status_code, 409)

    def test_csv_and_delete(self):
        self.register()
        self.c.post("/api/predict", content=self.img)
        self.assertIn("paper", self.c.get("/api/history.csv").text)
        self.assertEqual(self.c.delete("/api/history").json(), {"deleted": 1})
        self.assertEqual(self.c.get("/api/history").json(), [])

    def test_batch_queue(self):
        self.register()
        for name in ["plastic", "paper", "metal"]:
            self.c.post(
                "/api/predict?source=batch",
                content=(ROOT / "samples" / (name + ".jpg")).read_bytes(),
            ).raise_for_status()
        rows = self.c.get("/api/history").json()
        self.assertEqual(len(rows), 3)
        self.assertTrue(
            all(x["source"] == "batch" and x["inference_ms"] > 0 for x in rows)
        )

    def test_health(self):
        self.assertTrue(self.c.get("/api/health").json()["ready"])
        self.assertIs(app.model(), app.model())
        self.assertIs(head(), head())

    def test_rate_and_origin(self):
        self.assertEqual(
            self.c.post(
                "/api/logout", headers={"Origin": "https://example.com"}
            ).status_code,
            403,
        )
        with patch.object(app, "RATE", 1):
            self.c.post("/api/logout")
            self.assertEqual(self.c.post("/api/logout").status_code, 429)

    def test_image_quality(self):
        for col in ("white", "black", "grey"):
            buf = io.BytesIO()
            Image.new("RGB", (80, 70), col).save(buf, "PNG")
            v = analyze(app.model(), buf.getvalue())
            self.assertEqual((v["decision"], v["label"]), ("pending", "unknown"))

    def test_known_class_rejection(self):
        s = dict(zip(LABELS, [0.9, 0.02, 0.02, 0.02, 0.02, 0.02]))
        self.assertEqual(decision(s, True)["label"], "unknown")
        self.assertEqual(decision(s)["decision"], "accepted")
        self.assertEqual(
            decision(dict(zip(LABELS, [0.45, 0.44, 0.04, 0.03, 0.02, 0.02])))["reason"],
            "uncertain",
        )

    def test_corrupted_and_unsupported(self):
        buf = io.BytesIO()
        Image.new("RGB", (80, 70), "red").save(buf, "GIF")
        for raw in (self.img[:70], buf.getvalue(), b"", b"GIF89a"):
            self.assertEqual(
                self.c.post("/api/predict?save=false", content=raw).status_code, 400
            )

    def test_alpha_and_size(self):
        for size in [(50, 50), (10, 100)]:
            b = io.BytesIO()
            Image.new("RGBA", size, (0, 0, 0, 0)).save(b, "PNG")
            if size[0] == 10:
                self.assertRaises(ValueError, prepare, b.getvalue())
            else:
                self.assertGreater(prepare(b.getvalue()).min(), 1)

    def test_exif(self):
        image = Image.new("RGB", (80, 40), "red")
        image.paste("blue", (0, 0, 40, 40))
        exif = Image.Exif()
        exif[274] = 6
        buf = io.BytesIO()
        image.save(buf, "JPEG", exif=exif)
        x = prepare(buf.getvalue())
        self.assertLess(x[0, 20, 100], x[0, 200, 100])  # blue left becomes blue top

    
    def test_migration(self):
        with closing(sqlite3.connect(app.DB)) as conn:
            with conn:
                conn.execute(
                    "CREATE TABLE predictions (id INTEGER PRIMARY KEY,label TEXT,score REAL,decision TEXT,confirmed TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP)"
                )
                conn.execute(
                    "INSERT INTO predictions(label,score,decision) VALUES ('metal',0.8,'accepted')"
                )
        self.assertEqual(storage.rows(app.DB)[0]["model"], "1.0")


    def test_review_feedback(self):
        self.register()
        pred = self.c.post("/api/predict", content=self.img).json()
        key = "/api/history/" + str(pred["id"])
        self.assertEqual(
            self.c.put(key, json={"label": "textile"}).json()["confirmed"], "textile"
        )
        path = next(app.DB.parent.glob("*.sqlite3"))
        with storage.connect(path) as db:
            self.assertEqual(
                db.execute("SELECT count(*) FROM feedback").fetchone()[0], 1
            )
        self.c.delete(key)
        with storage.connect(path) as db:
            self.assertEqual(
                db.execute("SELECT count(*) FROM feedback").fetchone()[0], 0
            )

    def test_scene_history_and_new_categories(self):
        self.register()
        for label in ("battery", "footwear", "electronics"):
            row = self.c.post("/api/predict?source=scene", content=self.img).json()
            self.assertEqual(row["source"], "scene")
            resp = self.c.put("/api/history/" + str(row["id"]), json={"label": label})
            self.assertEqual(resp.json()["confirmed"], label)
        self.assertEqual(len(self.c.get("/api/history").json()), 3)
        self.assertEqual(
            self.c.post("/api/predict?source=invalid", content=self.img).status_code,
            422,
        )

    def test_exported_locator(self):
        import gzip, json, onnxruntime as ort

        folder = ROOT / "docs/engine"
        spec = json.loads((folder / "items.json").read_text())
        session = ort.InferenceSession(
            gzip.decompress((folder / "items.bin").read_bytes()),
            providers=["CPUExecutionProvider"],
        )
        with Image.open(ROOT / "docs/examples/bottles.jpg") as p:
            x = np.asarray(
                p.convert("RGB").resize((320, 320), Image.Resampling.BILINEAR),
                dtype=np.float32,
            )
        raw = session.run(None, {"pixels": x.transpose(2, 0, 1)[None] / 127.5 - 1})[0]
        self.assertEqual(raw.shape, (1, 5, 20, 20))
        self.assertTrue(np.isfinite(raw).all())
        self.assertGreaterEqual(
            np.count_nonzero(1 / (1 + np.exp(-raw[0, 0])) >= spec["threshold"]), 5
        )

    def test_review_parameter_integrity(self):
        from classifier import extra_review_head
        import json

        weights, bias, threshold = extra_review_head()
        self.assertEqual(weights.shape, (4, 960))
        self.assertTrue(np.isfinite(weights).all() and np.isfinite(bias).all())
        report = json.loads((ROOT / "reports/review-head.json").read_text())
        self.assertAlmostEqual(float(threshold), report["threshold"], places=5)
