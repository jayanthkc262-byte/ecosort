"""End-to-end tests use their own temporary review history."""

from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
import app
from classifier import LABELS, ROOT


class TestEcoSort(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        db = patch.object(app, "DB", Path(temp.name) / "test.db")
        db.start()
        self.addCleanup(db.stop)
        self.client = TestClient(app.app)
        self.addCleanup(self.client.close)
        app.visits.clear()
        self.client.post(
            "/api/register",
            json={"username": "tester", "password": "temporary-test-only"},
        )

    def photo(self, k="paper"):
        raw = (ROOT / "samples" / f"{k}.jpg").read_bytes()
        reply = self.client.post(
            "/api/predict", content=raw, headers={"Content-Type": "image/jpeg"}
        )
        self.assertEqual(reply.status_code, 200)
        return reply.json()

    def test_app_assets(self):
        for path in [
            "/",
            "/assets/app.js",
            "/assets/style.css",
            "/samples/plastic.jpg",
            "/docs",
        ]:
            self.assertEqual(self.client.get(path).status_code, 200)

    def test_threshold(self):
        self.assertTrue(app.needs_review(0.799))
        self.assertFalse(app.needs_review(0.8))
        self.assertFalse(app.needs_review(0.95))

    def test_six_scores(self):
        for k in LABELS:
            out = self.photo(k)
            self.assertEqual(set(out["scores"]), set(LABELS))
            self.assertAlmostEqual(sum(out["scores"].values()), 1, places=5)
            self.assertEqual(out["score"], max(out["scores"].values()))

    def test_paper(self):
        item = self.photo()
        self.assertEqual((item["label"], item["decision"]), ("paper", "accepted"))

    def test_low_score(self):
        self.assertEqual(self.photo("trash")["decision"], "pending")

    def test_review_and_history(self):
        item = self.photo("trash")
        url = "/api/history/" + str(item["id"])
        self.assertEqual(self.client.put(url, json={"label": "trash"}).status_code, 200)
        saved = self.client.get("/api/history").json()[0]
        self.assertEqual(saved["decision"], "reviewed")
        self.assertEqual(saved["confirmed"], "trash")
        self.assertEqual(saved["label"], item["label"])
        self.assertEqual(self.client.put(url, json={"label": "metal"}).status_code, 409)

    def test_unknown(self):
        self.assertEqual(
            self.client.put("/api/history/123", json={"label": "glass"}).status_code,
            404,
        )
        self.assertEqual(
            self.client.put("/api/history/123", json={"label": "n/a"}).status_code, 422
        )

    def test_invalid_photo(self):
        self.assertEqual(
            self.client.post("/api/predict", content=b"not an image").status_code, 400
        )
        self.assertEqual(self.client.get("/api/history").json(), [])

    def test_file_size(self):
        with patch.object(app, "LIMIT", 10):
            self.assertEqual(
                self.client.post("/api/predict", content=b"x" * 11).status_code, 413
            )

    def test_holdout(self):
        report = self.client.get("/api/evaluation").json()
        self.assertEqual(report["test"], 505)
        self.assertEqual(sum(sum(row) for row in report["matrix"]), 505)
        self.assertAlmostEqual(report["correct"] / report["test"], report["accuracy"])


if __name__ == "__main__":
    unittest.main()
