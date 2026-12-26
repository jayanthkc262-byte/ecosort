"""The review rule used by the API. This file also runs on its own."""

THRESHOLD = 0.80


def needs_review(confidence: float) -> bool:
    """Send a prediction to the queue only when its score is below the threshold."""
    review = confidence < THRESHOLD  # Set your first breakpoint here.
    return review


if __name__ == "__main__":
    for score in (0.62, 0.80):
        decision = "pending" if needs_review(score) else "accepted"
        print(f"Score {score:.2f} -> {decision}")
