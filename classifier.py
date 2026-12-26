"""Shared decoding contract and persistent ONNX inference for EcoSort."""

from functools import lru_cache
from io import BytesIO
from pathlib import Path
import json
import os
import time
import numpy as np
from PIL import Image, ImageOps
import onnxruntime as ort

ROOT = Path(__file__).resolve().parent
LABELS = ("cardboard", "glass", "metal", "paper", "plastic", "trash")
MEAN = np.float32([0.485, 0.456, 0.406])
STD = np.float32([0.229, 0.224, 0.225])
VERSION = "4.0"
THRESHOLD = 0.80


def prepare(raw):
    with Image.open(BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as image:
        if (
            image.width * image.height > 16_000_000
            or min(image.size) < 32
            or max(image.size) > 16384
        ):
            raise ValueError("Use 32 px to 16 MP.")
        if getattr(image, "is_animated", False):
            raise ValueError("Use a still image.")
        image = ImageOps.exif_transpose(image)
        if "A" in image.getbands() or "transparency" in image.info:
            alpha = image.convert("RGBA")
            image = Image.alpha_composite(Image.new("RGBA", image.size, "white"), alpha)
        image = image.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
        arr = np.asarray(image, dtype=np.float32)
    return ((arr / 255.0 - MEAN) / STD).transpose(2, 0, 1)


def engine(graph=None, threads=None):
    options = ort.SessionOptions()
    options.intra_op_num_threads = threads or max(
        1, min(8, int(os.getenv("ECOSORT_THREADS", "2")))
    )
    return ort.InferenceSession(
        str(graph or ROOT / "model/features.onnx"),
        options,
        providers=["CPUExecutionProvider"],
    )


def embeddings(session, images, views=2):
    batch = np.stack(images)
    if views == 2:
        batch = np.concatenate((batch, batch[:, :, :, ::-1]))
    features = session.run(None, {session.get_inputs()[0].name: batch})[0]
    return features.reshape(views, len(images), -1).mean(axis=0)


@lru_cache(maxsize=1)
def head():
    with np.load(ROOT / "model/head.npz", allow_pickle=False) as params:
        h = {k: params[k] for k in params.files}
    d = len(h["gate"])
    if (
        tuple(h["labels"]) != LABELS
        or h["weights"].shape != (6, d)
        or h["bias"].shape != (6,)
        or int(h["views"]) not in (1, 2)
        or not float(h["temperature"]) > 0
        or any(not np.isfinite(v).all() for k, v in h.items() if k != "labels")
    ):
        raise ValueError("Invalid parameters or label order")
    return h


def quality(tensor):
    grey = (tensor * STD[:, None, None] + MEAN[:, None, None]).mean(axis=0) * 255
    light = grey.mean()
    if light < 22 or light > 249:
        return "exposure"
    if (
        grey.std() < 9
        or np.abs(np.diff(grey, axis=1)).mean() + np.abs(np.diff(grey, axis=0)).mean()
        < 1
    ):
        return "detail"
    return ""


def decision(scores, excluded=False, quality_issue=""):
    top = max(scores, key=scores.get)
    score = scores[top]
    reason = quality_issue or (
        "outside"
        if excluded
        else "uncertain"
        if score < 0.5
        else "low"
        if score < THRESHOLD
        else ""
    )
    return dict(
        scores=scores,
        label="unknown" if reason and reason != "low" else top,
        score=score,
        decision="pending" if reason else "accepted",
        reason=reason,
        model=VERSION,
    )


@lru_cache(maxsize=1)
def specialist():
    params = np.fromfile(ROOT / "docs/engine/specialist.bin", dtype="<f8")
    return params[:2880].reshape(3, 960), params[2880:]


@lru_cache(maxsize=1)
def extra_review_head():
    params = np.fromfile(ROOT / "docs/engine/review.bin", dtype="<f4")
    if len(params) != 3845 or not np.isfinite(params).all():
        raise ValueError("Invalid extended review model.")
    return params[:3840].reshape(4, 960), params[3840:3844], params[-1]


def extra_review(x):
    w, b, threshold = extra_review_head()
    logits = w @ x[:960] + b
    probs = np.exp(logits - logits.max())
    if probs.max() / probs.sum() >= threshold:
        return ("", "battery", "footwear", "electronics")[probs.argmax()]
    return ""


def analyze(session, raw):
    start = time.perf_counter()
    tensor = prepare(raw)
    issue = quality(tensor)
    h = head()
    begin = time.perf_counter()
    x = embeddings(session, [tensor], int(h["views"]))[0]
    z = (h["weights"] @ x + h["bias"]) / h["temperature"]
    p = np.exp(z - z.max())
    scores = dict(zip(LABELS, (p / p.sum()).tolist()))
    if not np.isfinite(p).all():
        raise RuntimeError("Invalid prediction")
    result = decision(scores, bool(h["gate"] @ x + h["offset"] >= 0), issue)
    result["suggestion"] = ""
    if result["reason"] == "outside":
        w, b = specialist()
        z = w @ x[:960] + b
        prob = np.exp(z - z.max())
        if prob.max() / prob.sum() >= 0.8:
            result["suggestion"] = ("food", "textile", "vegetation")[z.argmax()]
    suggestion = "" if issue else extra_review(x)
    if suggestion:
        result.update(
            suggestion=suggestion, reason="outside", decision="pending", label="unknown"
        )
    end = time.perf_counter()
    return dict(
        **result,
        ms=round((end - start) * 1000, 2),
        inference_ms=round((end - begin) * 1000, 2),
    )


def predict(session, raw):
    return analyze(session, raw)["scores"]
