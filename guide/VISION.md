# EcoSort camera and scene guide

## Try it in one minute

1. Open **Scene** and choose **Try sample scene**. The app downloads a photo of bottles and runs the detector and classifier on your device. Click a number or material chip to inspect that crop. This demonstration image comes from the tuning split and never enters history.
2. For your own photo, choose **Change file**. Spread the items apart and include the whole outline of each one. The app starts the photo scan automatically. If a box misses an item, choose **Select area**, drag over just that item and choose **Scan area**. Use **Scan full frame** for one item when a detected box cuts it off.
3. For a still camera photo, choose **Live camera**, allow video, turn off **Auto scan** and press **Capture**. Inspect the still, then choose **Retake**, tap one box or use **Use photo** or **Scan all**. A live stream remains open during review so you can retake. **Stop**, switching modes or hiding the tab releases it.
4. For hands-free use, leave **Auto scan** on. Keep the object steady and lit. Allow a moment for the initial model download. Check the status under the frame for light, focus and motion prompts. Zoom, lens switching, continuous focus and flashlight depend on the camera and browser.
5. For a recorded clip, choose **Scene**, select a browser-playable video up to 250 MiB and press play. Pause or use **Capture** to freeze a specific moment. Video analysis samples playback. A brief appearance can pass between samples.

Signing in lets you keep scan metadata and corrections. Camera and video logging start off. Scene photos follow the upload preference. The sample scene is excluded. Drawing over the same item replaces its box on screen. A fresh manual scan adds a result when logging is enabled. Use History to remove duplicates. The public app runs both models in the browser. The local edition uses the browser for boxes and the local Python process for material classification. Training does not run on your uploads or corrections.

## What each model does

| Component | Input | Output | Main limitation |
|---|---|---|---|
| Item detector | 320 × 320 RGB | Up to eight proposed boxes | May group overlapping objects or split a single one |
| Material classifier | 224 × 224 RGB crop or single image | Six scores and a review decision | Appearance can confuse glass with plastic, especially on bottles |
| Supplementary checks | Shared visual features | Food, textile, vegetation, battery, electronics or footwear suggestions | These remain pending until a user checks the item |

The camera estimates exposure and contrast on a 96 × 96 frame. A 16 × 16 colour signature measures change. Matching uses box overlap and appearance, with one previous identity assigned at most once per frame. The live camera waits for repeat detections before classifying. The sampling delay adapts between 110 and 950 ms after processing. Automatic scans can still repeat when an object leaves the scene, lighting changes or a track is lost. These tracks cannot provide a reliable count of physical objects.

Automatic crops add a small margin. Very narrow crops receive neutral borders to reduce distortion. Manual rectangles use exactly the selected image region before padding. The classifier does not receive the scene filename or the expected demo label.

## Detector training and measurement

The detector uses frozen TorchVision MobileNetV3 features from SSDLite with COCO weights. A separately trained convolutional head predicts a centre heatmap, position offsets and log dimensions on a 20 × 20 grid. Fitting used 2,642 source photos with 3,901 boxes and 2,150 two- or four-image mosaics made only from training photos. Images with a matching validation filename stem or byte hash were removed from training, along with repeated training bytes.

The first 100 validation photos selected epoch 10 of 20 and threshold 0.42. The remaining 297 photos measured localization with the exported ONNX graph. Duplicate suppression uses intersection over union above 0.40. A prediction counts as a hit at intersection over union of at least 0.50 with one unmatched ground-truth box.

| Test group | Images | Reference objects | Predicted boxes | Matches | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|
| All test photos | 297 | 430 | 389 | 310 | 79.69% | 72.09% |
| Multi-item subset | 42 | 175 | 121 | 69 | 57.02% | 39.43% |

The subset is included in the first row. In crowded photos 106 of 175 annotated objects went undetected. Use manual selection or a new single-item photo. The median warm CPU locator call took 16.6 ms in the test environment. This excludes preprocessing, per-crop classification, display, browser loading and saving. No phone frame rate or end-to-end camera accuracy has been measured.

## Additional review training

The new linear head uses the first 960 frozen MobileNetV3 features. It learned from the base set, 5,886 additional labelled examples across splits, and 1,716 crop augmentations generated only from training photos. Battery and footwear images were partitioned by content hash. Electronics preserved the supplied partitions. Exact repeated auxiliary image bytes were skipped. The selected checkpoint was epoch 35 with a 0.65 threshold. Class zero includes ordinary items and cases below threshold.

| Source label | No extra suggestion | Battery | Footwear | Electronics |
|---|---:|---:|---:|---:|
| Base set | 1,456 | 0 | 0 | 0 |
| Battery | 13 | 201 | 0 | 2 |
| Footwear | 16 | 0 | 326 | 0 |
| Electronics | 8 | 1 | 0 | 261 |

Scores above measure only the additional check. Earlier results were inspected during development. These data can contain similar images and the detector and classifier datasets may share scenes. Use a fresh, scene-separated phone study for a deployment claim. A missing warning cannot establish that an item is safe. Ask your local collector if unsure.

## Reproduction

Use Python 3.12 and a disposable copy. The combined training commands download datasets and model weights and overwrite the model files in that copy. The included weights already support normal use. See [data sources](../docs/credits.txt) for download locations and attribution.

```sh
python -m pip install -r requirements-vision.txt
python train.py training-cache --compare --release
python vision/train_detector.py training-cache
python vision/train_review.py training-cache training-cache
python verify_browser.py
python vision/verify_detector.py
```

The review script takes the auxiliary cache followed by the primary training cache, which holds the manifest, TrashNet archive and feature tensors. If Kaggle requires a manual download, put the two unmodified files in the first cache as expanded.zip and ewaste.zip. The script checks the expected SHA-256 digests. Clear derived feature caches if changing the input datasets. Check [detector metrics](../reports/detection.json) and [review metrics](../reports/review-head.json) after each rebuild.

The verification commands use the packaged fixtures by default. The optional directory passed to the detector verifier supplies additional scene*.jpg photos. It compares box coordinates and scores at a tolerance of 0.001 on identical decoded pixels. It measures implementation consistency, independent of object labels.
