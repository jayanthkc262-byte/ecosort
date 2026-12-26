import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from fastapi.testclient import TestClient
from app import create_app


class ApiTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "cases.sqlite3"
        self.api = TestClient(create_app(self.db))
        self.addCleanup(self.api.close)

    def send(self, label=0, confidence=0.6):
        return self.api.post("/predictions", json={"class_id": label, "confidence": confidence})

    def review(self, number=1, label=0):
        return self.api.put(f"/reviews/{number}", json={"class_id": label})

    def test_class_zero_is_valid(self):
        self.assertEqual(self.send(0, 1).json()["final_id"], 0)

    def test_below_threshold(self):
        self.assertEqual(self.send(5, 0.799).json()["status"], "pending")

    def test_exact_threshold(self):
        self.assertEqual(self.send(1, 0.80).json()["status"], "accepted")

    def test_confidence_bounds(self):
        for val in [-0.1, 1.01, "0.2", True]:
            self.assertEqual(self.send(0, val).status_code, 422)

    def test_bad_classes(self):
        for label in [-1, 6, None, "2", True]:
            self.assertEqual(self.send(label).status_code, 422)

    def test_correction_preserves_prediction(self):
        self.send(4, 0)
        row = self.review().json()
        self.assertEqual((row["class_id"], row["final_id"]), (4, 0))
        self.assertEqual(self.api.get("/reviews").json(), [])

    def test_missing(self):
        self.assertEqual(self.review(100).status_code, 404)

    def test_already_accepted(self):
        self.send(2, 0.9)
        self.assertEqual(self.review().status_code, 409)

    def test_duplicate(self):
        self.send()
        self.review()
        self.assertEqual(self.review(label=3).status_code, 409)

    def test_summary(self):
        self.send(2)
        self.send(2)
        self.send()
        self.send(1, 1)
        self.review()
        self.review(3)
        self.assertEqual(self.api.get("/summary").json(),
                         dict(accepted=1, pending=1, reviewed=2, corrected=1))

    def test_confirmation_is_not_a_correction(self):
        self.send(3, 0.42)
        self.review(label=3)
        counts = self.api.get("/summary").json()
        self.assertEqual((counts["reviewed"], counts["corrected"]), (1, 0))

    def test_conflict_preserves_first_reviewer_decision(self):
        self.send(5, 0.62)
        self.review(label=0)
        self.assertEqual(self.review(label=5).status_code, 409)
        self.assertEqual(self.api.get("/summary").json()["corrected"], 1)

    def test_persistence(self):
        self.send()
        with TestClient(create_app(self.db)) as other:
            self.assertEqual(len(other.get("/reviews").json()), 1)

    def test_queue_order_and_limit(self):
        self.send(4)
        self.send(5)
        rows = self.api.get("/reviews?limit=1").json()
        self.assertEqual([r["class_id"] for r in rows], [4])
