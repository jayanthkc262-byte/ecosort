# EcoSort – AI-Based Waste Classification: technical documentation

This document consolidates the implementation contract. The linked guides contain detailed reproduction commands and experimental evidence.

## Architecture and interfaces

React source in `src/` is compiled into `docs/` by `build.cjs`. The hosted worker performs ONNX/WASM inference; local FastAPI receives raw image bytes and uses cached CPU ONNX sessions. Camera detection runs in the browser in both editions. Hosted account adapters are in `hosting/` and `netlify/`. The local database is SQLite; the Workers adapter uses D1 and the Netlify adapter uses Blobs. See [operations and endpoint table](guide/OPERATIONS.md) and [Netlify deployment](guide/NETLIFY.md).

## Model and training

The primary model uses frozen MobileNetV3 Large features (960 dimensions) and three 192-unit dropout MLP heads trained with AdamW, weighted loss and validation-selected temperature scaling. The exported graph incorporates the projections; `model/head.npz` contains the final parameters. The legacy MobileNetV2 graph is retained for comparison. The detector uses frozen SSDLite features with a trained convolutional localization head; it is not YOLO. The supplementary heads provide review suggestions, not confirmed additional classes. See [training, splits, augmentation and conversion](guide/MODEL.md) and [detector methodology](guide/VISION.md).

## Input and review contract

JPEG, PNG and WebP still images; up to 8 MiB at the API, 16 MP, minimum dimension 32 pixels. EXIF orientation, alpha compositing on white, RGB conversion, bilinear 224×224 resizing, ImageNet mean (0.485, 0.456, 0.406) and standard deviation (0.229, 0.224, 0.225), CHW float32. The six ordered labels are cardboard, glass, metal, paper, plastic, trash. Scores are temperature-scaled softmax values, not guaranteed probabilities of safe disposal. Exposure/detail and scope gates can trigger Unknown; below 0.50 is uncertain, below 0.80 is pending. Supplemental suggestions also require review. The locator uses 320×320 RGB and its own threshold (0.42). See `classifier.py`, `docs/engine/spec.json`, `docs/engine/items.json` and `docs/engine/review.json`.

## Persistence and privacy

`accounts.py` defines users (name, uid, salt, verifier) and sessions (hashed id, owner, expiry). `storage.py` defines predictions (id, label, score, decision, confirmed, created, scores, reason, source, model, ms, inference_ms, sample, suggestion) and feedback (prediction foreign key, corrected_label, reviewed_at). Per-user local files isolate histories; deleting predictions cascades feedback. Passwords use salted scrypt; sessions expire after 24 hours. Images are not persisted by the production history path. Local API binds to loopback; hosted scores are client-supplied and not attested. Corrections do not retrain. No password recovery is implemented. See [API and security details](guide/OPERATIONS.md).

## Performance and limitations

[Evaluation PDF](reports/Model-Evaluation.pdf) and [machine-readable metrics](reports/exported.json) provide historical measured classification results. [Detector metrics](reports/detection.json) report location precision/recall independently of material accuracy. [Latency](reports/latency.json) describes a previous CPU benchmark, not a device guarantee. The recycling assistant and impact estimates are rule-based, not a generative model or verified environmental savings. The isolated `extras/review-demo` contains simulated inputs and is not part of production inference. Crowded scenes, mixed materials, unknown items and hazardous waste remain difficult. Physical camera accuracy is not established.

## Validation and reproduction

See [QA](guide/QA.md), [publication checks](reports/PUBLICATION-CHECKS.md), [training](guide/MODEL.md), [vision](guide/VISION.md) and [asset checksums](reports/model-sha256.json). The CI workflow runs dependency installation, syntax checks, Python tests, JavaScript tests, browser parity and Playwright. A passing remote workflow is not claimed until GitHub runs it. Dataset rights and attribution are documented in [NOTICE](NOTICE.md) and [credits](docs/credits.txt).
