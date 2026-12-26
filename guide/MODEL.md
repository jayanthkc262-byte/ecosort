# Training, evaluation and limitations

See [camera and scene detection](VISION.md) for the trained detector, the additional battery, footwear and electronics checks, and their separate measurements. This document covers the six-class baseline comparison.

## Audit

The first archive included Python and WebAssembly editions of the same MobileNetV2 backbone, a 6 × 1,280 head, a split file, seven distinct demo photos and test metrics. The Rebuild ZIP supplied matching Python code and weights. The VS Code ZIP was a metadata-only exercise. There were no raw training archives, notebooks, dedicated phone-photo failure set or trained waste object detector in those uploads. The baseline Python score and confusion matrix were reproduced from the checksum-verified TrashNet download.

The original Python path already cached the graph but opened the NumPy classifier on every inference. It was trained on a narrow distribution and had no way to reject unsupported objects. The web path did image decoding, two-view preprocessing and synchronous WASM work on the UI thread. Its first load included roughly 11 MB of runtime and weights. Reviewing the original wrapper example reproduced a confident incorrect paper prediction. The initial evaluation never established general phone-camera accuracy.

## Data

| Source | Training | Validation | Test | Used for |
|---|---:|---:|---:|---|
| TrashNet | 1,716 | 303 | 505 | Six primary labels |
| RealWaste shared classes | 2,437 | 432 | 718 | Six primary labels |
| RealWaste other classes | 793 | 139 | 233 | Scope filter and secondary suggestions |
| Total | 4,946 | 874 | 1,456 | 7,276 distinct files |

TrashNet uses the original split after removing three byte-identical duplicates from 2,527 files. RealWaste uses sorted image names, exact SHA-256 deduplication across sources and stratification across all nine original labels with split seeds 271 and 272. Miscellaneous Trash maps to trash. The complete file hashes, class numbers and partitions are in [the manifest](../model/manifest.csv). Targets 0–8 are cardboard, glass, metal, paper, plastic, trash, food organics, textile trash and vegetation, respectively.

Original and horizontally flipped images are used for fitting only within the training partition. Models are fit against indexed training features. Validation data determine regularization, temperatures, epoch and readout selection. Test photo features are evaluated separately. The fixed test partitions were examined in multiple development comparisons, so a fresh deployment study would provide stronger evidence. Hash deduplication does not rule out near-duplicate objects or scenes. No separate collection from the user's own camera was supplied.

## Experiments

| Frozen encoder and classifier | TrashNet | RealWaste |
|---|---:|---:|
| Original MobileNetV2, original head | 86.73% | 48.05% |
| ResNet18, refitted linear classifier | 78.81% | 73.54% |
| MobileNetV2, refitted linear classifier | 84.36% | 79.25% |
| MobileNetV3 Large, refitted linear classifier | 84.95% | 82.59% |
| MobileNetV3 Large, three neural heads | **91.09%** | **89.28%** |

The linear trials used domain-balanced weights, inverse square-root frequency weighting within each domain and three regularization settings. Some optimization runs reached their iteration cap. The released six-class head is the neural ensemble. The EfficientNetV2-S screen counted 20.18 million encoder parameters versus 2.97 million for MobileNetV3. Its size exceeded the browser budget. The timing screens ran under changing CPU load and are descriptive only. No EfficientNet accuracy or YOLO detection result is claimed. TACO's multi-object, instance-level task and per-photo rights require a separate data pipeline. No TACO files were used. The detector uses a separate labelled dataset. The backbone stays frozen and user corrections never trigger automatic retraining.

The released encoder yields 960 features. Three dropout-regularized MLPs with 192 hidden units each were trained for up to 25 epochs with AdamW, class weighting and a cosine learning-rate schedule. Selected epochs were 25, 20 and 20. Their temperature-scaled logits are averaged. A shared 576-unit projection and the original features are concatenated in the ONNX graph. This keeps inference to one encoder pass per photo. The head file also holds the separate binary scope gate. See [readout trials](../reports/readout.json).

## Reading the numbers

| Metric | TrashNet | RealWaste |
|---|---:|---:|
| Top 3 | 99.01% | 99.30% |
| Macro F1 | 0.900 | 0.892 |
| Expected calibration error, 10 bins | 1.85% | 2.80% |
| Accepted after all quality and confidence checks | 432 / 505 | 515 / 718 |
| Correct among accepted | 415 / 432 | 500 / 515 |

The headline accuracy uses the highest of six scores on supported images before abstention. The [exported evaluation](../reports/exported.json) reruns original files through the deployed Python graph, including quality checks. Training-time accepted counts in candidate JSON exclude image-quality rules. The main errors include cardboard confused with paper and metal confused with plastic. TrashNet trash support is just 27 images. Use individual class rows and true-by-predicted matrices in [the PDF](../reports/Model-Evaluation.pdf).

The binary gate alone detected 206 of 233 unsupported examples and wrongly flagged 28 of 1,223 supported images. All rules together routed 217 of the 233 to review, leaving 16 incorrect automatic acceptances. The conditional three-class classifier was correct on 223 of 233 **when given only those three categories**. Across the full test set, 194 of 227 suggestions made by the gate and the 80% specialist threshold matched, before image-quality filters. This is why these suggestions require verification. The main score displayed beside Unknown is a top six-class score, not an unknown probability.

## Latency

One Linux CPU run used Python 3.12.16 and ONNX Runtime 1.32.0. Results below are milliseconds, using the original three threads and two updated threads. Each warm series used eight repeats of seven JPEGs. See [timings](../reports/latency.json).

| Stage | Before | After |
|---|---:|---:|
| One session load and first classification | 622.1 | 258.3 |
| Median warm inference after preprocessing | 54.8 | 15.6 |
| Median warm decode to result | 71.8 | 29.6 |
| p95 warm decode to result | 86.9 | 34.5 |

The updated FastAPI TestClient median was 20.2 ms over 27 warm guest requests in a separate run, excluding a network hop and history storage. Shared CPU load and file caches vary. The uncompressed graph grew from 8.84 MB to 14.09 MB. Browser assets total about 16 MB for the base model and runtime plus 6.2 MB on opening the camera or scene detector. First-use download and compilation may take several seconds. A public batch of nine images averaged 52.7 ms of browser model computation per image on the test browser. None of these timings guarantee an instant result on another device.

## Reproduce

Use a separate working copy. The raw data downloads total roughly 700 MiB. Python 3.12, CPU PyTorch 2.6 and TorchVision 0.21 were used. Where available, select the CPU distribution for these two dependencies before installing training requirements.

```sh
python -m pip install -r requirements-train.txt
python train.py training-cache --compare --release
python evaluate.py training-cache
python verify_browser.py
python benchmark.py
```

The release step expects the selected three-head, zero-linear-blend configuration and stops if new validation results select a different architecture. Floating-point differences may shift the selected epoch. For evaluation alone place the original archives in the given directory as `trashnet.zip` and `real.zip` with names and hashes from `datasets.py`. The packaged weights already work without retraining.

To improve reliability, collect consented local examples under different devices and lighting, separate whole scenes before splitting, measure false acceptance on hazardous and mixed objects and benchmark the combined system on those photos. No inference score establishes a disposal safety decision.
